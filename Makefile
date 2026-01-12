UUID = workspace-saver@msamek.gmail.com
DIST_DIR = dist/$(UUID)

.PHONY: all clean dist install uninstall

all: dist

dist:
	@echo "Building distribution..."
	@mkdir -p $(DIST_DIR)/schemas
	@cp extension.js $(DIST_DIR)/
	@cp metadata.json $(DIST_DIR)/
	@cp schemas/*.xml $(DIST_DIR)/schemas/
	@glib-compile-schemas $(DIST_DIR)/schemas/
	@echo "Distribution built in $(DIST_DIR)"

zip: dist
	@echo "Creating zip archive..."
	@cd dist && zip -r $(UUID).zip $(UUID)
	@echo "Created dist/$(UUID).zip"

install: dist
	@echo "Installing extension..."
	@mkdir -p $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
	@cp -r $(DIST_DIR)/* $(HOME)/.local/share/gnome-shell/extensions/$(UUID)/
	@echo "Extension installed. Restart GNOME Shell and enable with:"
	@echo "  gnome-extensions enable $(UUID)"

uninstall:
	@echo "Uninstalling extension..."
	@gnome-extensions disable $(UUID) 2>/dev/null || true
	@rm -rf $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
	@echo "Extension uninstalled."

clean:
	@rm -rf dist
