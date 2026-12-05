# Noted tools

Each directory under `tools/` contains a versioned `tool.json`. Noted bundles these manifests for offline use. Open Appearance → Tool marketplace, install a tool, then find or pin it in Writing tools. Built-in editor commands are always available.

## Make a tool

Copy an existing manifest, give it a unique lowercase ID and name, and edit its action. Select **Import tool** in the marketplace to preview and install the file. Increase the version to update an installed tool. To include a package in a distribution, add its path to `index.json` and rebuild Noted.

Templates insert editable paragraphs, headings, tasks, bullets, quotations and code blocks. Text tools can transform a selection or insert local dates. The sketch tool inserts a PNG into the note's asset store. An interactive component package can define its own controls, behavior, editable properties and saved state using Noted's component runtime. The progress tracker is a working example. Enable the exact component version in the existing component settings to run it. Removing a marketplace command preserves the content already inserted into notes.
