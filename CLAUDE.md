# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Workspace Saver (`workspace-saver@msamek.gmail.com`) is a GNOME Shell extension that saves and restores window positions and workspace assignments. Primary use case is KVM switch users who lose window layouts when switching machines.

## Build Commands

```bash
make              # Build distribution to dist/
make zip          # Create installable zip archive
make install      # Build and install to ~/.local/share/gnome-shell/extensions/
make uninstall    # Disable and remove installed extension
make clean        # Remove dist/ directory
```

After `make install`, you must restart GNOME Shell to load the new code:
- **Wayland**: Log out and log back in (required - no hot reload possible)
- **X11**: Alt+F2 → `r`

Then enable the extension:
```bash
gnome-extensions enable workspace-saver@msamek.gmail.com
```

## Architecture

Source files live at the project root. The Makefile builds a distribution in GNOME's required format (`dist/workspace-saver@msamek.gmail.com/`).

- **extension.js**: Main extension class using ES module format (GNOME 45+)
  - `enable()`/`disable()` lifecycle methods
  - Panel indicator with popup menu
  - Keyboard shortcuts via GSettings
  - Monitor change detection for auto-restore
  - Automatic background saving every 10 seconds (pauses during monitor transitions)
  - State saved to `$XDG_DATA_HOME/workspace-saver-state.json` (typically `~/.local/share/`)

- **schemas/*.gschema.xml**: GSettings schema for keybindings and preferences (compiled during build)

- **metadata.json**: Extension metadata (UUID, name, GNOME version compatibility)

## Key GNOME Shell APIs

- `Meta.Window`: window manipulation (move, resize, maximize, workspace changes)
- `GLib`: file I/O (`file_get_contents`, `file_set_contents`) and timers
- `Main.wm.addKeybinding()`: keyboard shortcut registration
- `global.display.connect('monitors-changed')`: monitor hotplug events

## Window Matching

Windows are matched by stable sequence number first (for same-session KVM switching), then by WM_CLASS + wmClassInstance, then by WM_CLASS only. This allows precise matching during KVM switches while still supporting session restarts.

## Logs

```bash
journalctl -f | grep -i workspacesaver
```
