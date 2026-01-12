# Workspace Saver - GNOME Shell Extension

A GNOME Shell extension that saves and restores window positions and workspace assignments. Designed for KVM switch users who lose their window layouts when switching machines.

## Features

- **Save/Restore window layout**: Captures position, size, workspace, and monitor for all windows
- **Keyboard shortcuts**: Quick save (Super+Shift+S) and restore (Super+Shift+R)
- **Panel indicator**: Menu-based access to save/restore functions
- **Auto-save**: Optional periodic saving every 30 seconds
- **Auto-restore on monitor change**: Automatically restores layout when monitors reconnect (useful for KVM)
- **Window state preservation**: Remembers maximized, minimized, and fullscreen states
- **Multi-monitor support**: Tracks which monitor each window was on

## Installation

### From Source

```bash
make install
```

Then restart GNOME Shell:
- **Wayland**: Log out and log back in
- **X11**: Press Alt+F2, type `r`, press Enter

Enable the extension:
```bash
gnome-extensions enable workspace-saver@msamek.gmail.com
```

Or use the GNOME Extensions app.

### From Distribution Zip

```bash
gnome-extensions install dist/workspace-saver@msamek.gmail.com.zip
```

## Usage

### Keyboard Shortcuts (Default)

| Shortcut | Action |
|----------|--------|
| `Super+Shift+S` | Save current window layout |
| `Super+Shift+R` | Restore saved window layout |

### Panel Menu

Click the restore icon in the top panel to access:
- Save Window Layout
- Restore Window Layout
- Auto-save toggle (saves every 30 seconds when enabled)

### Customizing Shortcuts

Use `dconf-editor` or `gsettings`:

```bash
# View current shortcuts
gsettings get org.gnome.shell.extensions.workspace-saver workspace-saver-save
gsettings get org.gnome.shell.extensions.workspace-saver workspace-saver-restore

# Change shortcuts
gsettings set org.gnome.shell.extensions.workspace-saver workspace-saver-save "['<Super><Alt>s']"
gsettings set org.gnome.shell.extensions.workspace-saver workspace-saver-restore "['<Super><Alt>r']"
```

## How It Works

1. **Window Identification**: Windows are matched by their WM_CLASS property (application identifier), not window ID, so windows can be matched across sessions even if they were closed and reopened.

2. **State Storage**: Layout is saved to `$XDG_DATA_HOME/workspace-saver-state.json` (typically `~/.local/share/workspace-saver-state.json`) as human-readable JSON.

3. **Workspace Handling**: If the saved layout requires more workspaces than currently exist, they are created automatically.

4. **Monitor Change Detection**: The extension listens for monitor connect/disconnect events and can auto-restore after a 2-second delay (to let GNOME settle).

## KVM Usage Tips

For best results with a KVM switch:

1. **Manual workflow**:
   - Before switching away: Press `Super+Shift+S` to save
   - After switching back: Press `Super+Shift+R` to restore

2. **Automatic workflow**:
   - Enable "Auto-save" in the panel menu
   - The extension will auto-restore when monitors reconnect

3. **EDID emulators**: Consider using HDMI/DP EDID emulator dongles for a hardware-level fix that prevents GNOME from seeing disconnects at all.

## Development

### Build Commands

```bash
make          # Build distribution in dist/
make zip      # Create installable zip archive
make install  # Install to local GNOME extensions
make clean    # Remove build artifacts
```

### Local Development

For iterative development:

```bash
./dev-reload.sh
```

This builds, installs, and attempts to reload the extension.

### View Logs

```bash
journalctl -f | grep -i workspacesaver
```

## Troubleshooting

### Extension won't enable

Check for errors:
```bash
journalctl -f -o cat /usr/bin/gnome-shell
```

### Keybindings don't work

Verify the schema compiled:
```bash
ls ~/.local/share/gnome-shell/extensions/workspace-saver@msamek.gmail.com/schemas/gschemas.compiled
```

If missing, reinstall with `make install`.

### Windows not restoring to correct position

- The extension matches by WM_CLASS, so if you have multiple windows of the same app, they may get swapped
- Check the save file to see what was captured:
  ```bash
  cat ~/.local/share/workspace-saver-state.json | jq .
  ```

## Uninstallation

```bash
make uninstall
```

## Compatibility

- GNOME Shell 45, 46, 47
- Wayland and X11 sessions

## License

MIT License - feel free to modify and distribute.
