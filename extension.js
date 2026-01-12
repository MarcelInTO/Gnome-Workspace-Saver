import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import St from 'gi://St';

export default class WorkspaceSaverExtension {
    constructor() {
        this._indicator = null;
        this._settings = null;
        this._autoSaveTimer = null;
        this._monitorChangeTimer = null;
        this._displayChangedId = null;
        this._saveFile = null;
        this._monitorTransition = false;
        this._expectedMonitorCount = 0;
    }

    enable() {
        this._saveFile = GLib.build_filenamev([
            GLib.get_user_data_dir(),
            'workspace-saver-state.json'
        ]);

        this._indicator = new PanelMenu.Button(0.0, 'Workspace Saver', false);

        const icon = new St.Icon({
            icon_name: 'view-restore-symbolic',
            style_class: 'system-status-icon',
        });
        this._indicator.add_child(icon);

        const saveItem = new PopupMenu.PopupMenuItem('Save Window Layout');
        saveItem.connect('activate', () => this._saveWindowState());
        this._indicator.menu.addMenuItem(saveItem);

        const restoreItem = new PopupMenu.PopupMenuItem('Restore Window Layout');
        restoreItem.connect('activate', () => this._restoreWindowState());
        this._indicator.menu.addMenuItem(restoreItem);

        Main.panel.addToStatusArea('workspace-saver', this._indicator);

        this._addKeybindings();

        // Initialize expected monitor count and start auto-save
        this._expectedMonitorCount = global.display.get_n_monitors();
        this._startAutoSave();

        this._displayChangedId = Main.layoutManager.connect('monitors-changed', () => {
            try {
                const currentCount = global.display.get_n_monitors();

                // Mark that we're in a monitor transition - don't auto-save
                this._monitorTransition = true;

                // Ignore if no monitors (KVM switching away)
                if (currentCount === 0) {
                    return;
                }

                if (this._monitorChangeTimer) {
                    GLib.source_remove(this._monitorChangeTimer);
                    this._monitorChangeTimer = null;
                }
                this._monitorChangeTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2000, () => {
                    this._monitorChangeTimer = null;
                    try {
                        const numMonitors = global.display.get_n_monitors();
                        if (numMonitors > 0) {
                            this._restoreWindowState(true);
                            this._expectedMonitorCount = numMonitors;
                        }
                        this._monitorTransition = false;
                    } catch (e) {
                        console.error(`[WorkspaceSaver] Error in auto-restore: ${e.message}`);
                        this._monitorTransition = false;
                    }
                    return GLib.SOURCE_REMOVE;
                });
            } catch (e) {
                console.error(`[WorkspaceSaver] Error in monitors-changed: ${e.message}`);
                this._monitorTransition = false;
            }
        });
    }

    disable() {
        try {
            this._removeKeybindings();
        } catch (e) {
            console.error(`[WorkspaceSaver] Error removing keybindings: ${e.message}`);
        }

        if (this._displayChangedId) {
            try {
                Main.layoutManager.disconnect(this._displayChangedId);
            } catch (e) {
                console.error(`[WorkspaceSaver] Error disconnecting display: ${e.message}`);
            }
            this._displayChangedId = null;
        }

        if (this._monitorChangeTimer) {
            try {
                GLib.source_remove(this._monitorChangeTimer);
            } catch (e) {
                console.error(`[WorkspaceSaver] Error removing timer: ${e.message}`);
            }
            this._monitorChangeTimer = null;
        }

        if (this._autoSaveTimer) {
            try {
                GLib.source_remove(this._autoSaveTimer);
            } catch (e) {
                console.error(`[WorkspaceSaver] Error removing auto-save timer: ${e.message}`);
            }
            this._autoSaveTimer = null;
        }

        if (this._indicator) {
            try {
                this._indicator.destroy();
            } catch (e) {
                console.error(`[WorkspaceSaver] Error destroying indicator: ${e.message}`);
            }
            this._indicator = null;
        }

        this._settings = null;
        this._saveFile = null;
    }

    _addKeybindings() {
        Main.wm.addKeybinding(
            'workspace-saver-save',
            this._getSettings(),
            Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this._saveWindowState()
        );

        Main.wm.addKeybinding(
            'workspace-saver-restore',
            this._getSettings(),
            Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this._restoreWindowState()
        );
    }

    _removeKeybindings() {
        Main.wm.removeKeybinding('workspace-saver-save');
        Main.wm.removeKeybinding('workspace-saver-restore');
    }

    _getSettings() {
        if (!this._settings) {
            const schemaDir = Gio.File.new_for_path(
                GLib.build_filenamev([
                    GLib.get_home_dir(),
                    '.local/share/gnome-shell/extensions/workspace-saver@msamek.gmail.com/schemas'
                ])
            );

            let schemaSource;
            if (schemaDir.query_exists(null)) {
                schemaSource = Gio.SettingsSchemaSource.new_from_directory(
                    schemaDir.get_path(),
                    Gio.SettingsSchemaSource.get_default(),
                    false
                );
            } else {
                schemaSource = Gio.SettingsSchemaSource.get_default();
            }

            const schema = schemaSource.lookup('org.gnome.shell.extensions.workspace-saver', true);
            if (!schema) {
                console.error('[WorkspaceSaver] Schema not found, keybindings will not work');
                return new Gio.Settings({ schema_id: 'org.gnome.shell.extensions.workspace-saver' });
            }
            this._settings = new Gio.Settings({ settings_schema: schema });
        }
        return this._settings;
    }

    _startAutoSave() {
        if (this._autoSaveTimer) {
            GLib.source_remove(this._autoSaveTimer);
            this._autoSaveTimer = null;
        }

        // Auto-save every 10 seconds, but only when monitors are stable
        this._autoSaveTimer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10, () => {
            try {
                const currentCount = global.display.get_n_monitors();
                if (!this._monitorTransition && currentCount === this._expectedMonitorCount && currentCount > 0) {
                    this._saveWindowState(true);
                }
            } catch (e) {
                console.error(`[WorkspaceSaver] Error in auto-save: ${e.message}`);
            }
            return GLib.SOURCE_CONTINUE;
        });
    }

    _getWindowIdentifier(window) {
        const wmClass = window.get_wm_class() || '';
        const wmClassInstance = window.get_wm_class_instance() || '';
        const title = window.get_title() || '';
        const stableSeq = window.get_stable_sequence();

        return {
            stableSeq: stableSeq,
            wmClass: wmClass,
            wmClassInstance: wmClassInstance,
            titlePattern: title.substring(0, 50),
        };
    }

    _saveWindowState(silent = false) {
        const windowData = [];
        const windows = global.get_window_actors();

        for (const actor of windows) {
            const window = actor.get_meta_window();

            if (!window ||
                window.get_window_type() !== Meta.WindowType.NORMAL ||
                window.is_skip_taskbar()) {
                continue;
            }

            const workspace = window.get_workspace();
            if (!workspace) continue;

            const rect = window.get_frame_rect();
            const monitor = window.get_monitor();

            const data = {
                identifier: this._getWindowIdentifier(window),
                workspace: workspace.index(),
                monitor: monitor,
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height,
                maximized: window.get_maximized(),
                minimized: window.minimized,
                fullscreen: window.is_fullscreen(),
            };

            windowData.push(data);
        }

        const json = JSON.stringify(windowData, null, 2);
        try {
            GLib.file_set_contents(this._saveFile, json);
            if (!silent) {
                Main.notify('Workspace Saver', `Saved ${windowData.length} window positions`);
            }
        } catch (e) {
            console.error(`[WorkspaceSaver] Error saving: ${e.message}`);
            if (!silent) {
                Main.notify('Workspace Saver', `Error saving: ${e.message}`);
            }
        }
    }

    _restoreWindowState(silent = false) {
        let savedData;
        try {
            const [ok, contents] = GLib.file_get_contents(this._saveFile);
            if (!ok) {
                return;
            }
            const decoder = new TextDecoder('utf-8');
            savedData = JSON.parse(decoder.decode(contents));
        } catch (e) {
            if (!silent) {
                Main.notify('Workspace Saver', 'No saved layout found');
            }
            return;
        }

        const windows = global.get_window_actors();
        const numMonitors = global.display.get_n_monitors();
        let restoredCount = 0;

        for (const actor of windows) {
            const window = actor.get_meta_window();

            if (!window ||
                window.get_window_type() !== Meta.WindowType.NORMAL ||
                window.is_skip_taskbar()) {
                continue;
            }

            const identifier = this._getWindowIdentifier(window);

            const saved = this._findMatchingWindow(savedData, identifier);
            if (!saved) {
                continue;
            }

            try {
                const workspaceManager = global.workspace_manager;
                while (workspaceManager.get_n_workspaces() <= saved.workspace) {
                    workspaceManager.append_new_workspace(false, global.get_current_time());
                }

                if (window.get_maximized()) {
                    window.unmaximize(Meta.MaximizeFlags.BOTH);
                }
                if (window.is_fullscreen()) {
                    window.unmake_fullscreen();
                }

                const targetWorkspace = workspaceManager.get_workspace_by_index(saved.workspace);
                if (targetWorkspace) {
                    window.change_workspace(targetWorkspace);
                }

                const targetMonitor = saved.monitor < numMonitors ? saved.monitor : 0;
                if (targetMonitor !== window.get_monitor()) {
                    window.move_to_monitor(targetMonitor);
                }

                window.move_resize_frame(
                    false,
                    saved.x,
                    saved.y,
                    saved.width,
                    saved.height
                );

                if (saved.fullscreen) {
                    window.make_fullscreen();
                } else if (saved.maximized === Meta.MaximizeFlags.BOTH) {
                    window.maximize(Meta.MaximizeFlags.BOTH);
                } else if (saved.maximized === Meta.MaximizeFlags.HORIZONTAL) {
                    window.maximize(Meta.MaximizeFlags.HORIZONTAL);
                } else if (saved.maximized === Meta.MaximizeFlags.VERTICAL) {
                    window.maximize(Meta.MaximizeFlags.VERTICAL);
                }

                if (saved.minimized && !window.minimized) {
                    window.minimize();
                } else if (!saved.minimized && window.minimized) {
                    window.unminimize();
                }

                restoredCount++;
            } catch (e) {
                console.error(`[WorkspaceSaver] Error restoring ${identifier.wmClass}: ${e.message}`);
            }
        }

        if (!silent) {
            Main.notify('Workspace Saver', `Restored ${restoredCount} window positions`);
        }
    }

    _findMatchingWindow(savedData, identifier) {
        // First pass: match by stable sequence (same window, same session)
        for (let i = 0; i < savedData.length; i++) {
            const saved = savedData[i];
            if (saved.identifier.stableSeq === identifier.stableSeq) {
                savedData.splice(i, 1);
                return saved;
            }
        }

        // Second pass: exact match on wmClass + wmClassInstance (for new windows)
        for (let i = 0; i < savedData.length; i++) {
            const saved = savedData[i];
            if (saved.identifier.wmClass === identifier.wmClass &&
                saved.identifier.wmClassInstance === identifier.wmClassInstance) {
                savedData.splice(i, 1);
                return saved;
            }
        }

        // Third pass: match on wmClass only
        for (let i = 0; i < savedData.length; i++) {
            const saved = savedData[i];
            if (saved.identifier.wmClass === identifier.wmClass) {
                savedData.splice(i, 1);
                return saved;
            }
        }

        return null;
    }
}
