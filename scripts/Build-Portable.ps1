param([ValidateSet('alpha','reading-review')][string]$Label='alpha')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
function Get-NotedSha256([string]$Path){
 $stream=[IO.File]::OpenRead($Path);$algorithm=[Security.Cryptography.SHA256]::Create()
 try {return ([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-','').ToLowerInvariant()} finally {$algorithm.Dispose();$stream.Dispose()}
}
$repoRoot=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
Push-Location -LiteralPath $repoRoot
try {
 $sourceCommit=(& git rev-parse HEAD).Trim()
 if($LASTEXITCODE -ne 0){throw 'Cannot identify source commit'}
 if((& git status --porcelain)){throw 'Commit and verify source before packaging a portable build'}
 # Rebuild here rather than trusting possibly stale files in target/release.
 & npm.cmd run check
 if($LASTEXITCODE -ne 0){throw 'Frontend type-check failed; no package created'}
 & npm.cmd run build
 if($LASTEXITCODE -ne 0){throw 'Frontend build failed; no package created'}
 & cargo.exe build --manifest-path src-tauri/Cargo.toml --release --features custom-protocol --bin noted --bin noted-agent --bin noted-private-import
 if($LASTEXITCODE -ne 0){throw 'Windows release build failed; no package created'}
 if((& git status --porcelain) -or ((& git rev-parse HEAD).Trim() -ne $sourceCommit)){throw 'Source changed during the build; commit and retry packaging'}
 $stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
 $destination=Join-Path $repoRoot ('output\portable-'+$stamp+'-'+$sourceCommit.Substring(0,7))
 if(Test-Path -LiteralPath $destination){throw 'Package destination exists'}
 New-Item -ItemType Directory -Path $destination | Out-Null
 foreach($name in @('noted.exe','noted-agent.exe','noted-private-import.exe')){
  $binary=Join-Path $repoRoot ('src-tauri\target\release\'+$name)
  if(-not(Test-Path -LiteralPath $binary -PathType Leaf)){throw "Build $name before packaging"}
  Copy-Item -LiteralPath $binary -Destination (Join-Path $destination $name)
 }
 $readme=@'
Noted Windows portable alpha (reading-review builds are labeled in the ZIP filename)

Extract this entire archive into a new local folder. Windows x64 and installed Microsoft Edge WebView2 are required. For an isolated trial, open PowerShell in that folder and run the following command:

powershell -NoProfile -File .\Start-IsolatedPreview.ps1

Do NOT double-click noted.exe for a trial: it uses ordinary Noted data unless overridden. Do not start the agent companion during this trial. This build is unsigned; no installer or automatic update is included. No license, signing certificate or public distribution decision is made by generating this private test package.

The isolated launcher verifies payloads, creates a NEW empty trial under the local temporary folder, and sets child-only workspace, WebView profile, app-data, Codex-home and temporary paths. Generation is disabled; inherited API credentials and model/browser overrides are removed from that child. No agent is started. It prints retained trial paths, never changes installed Noted or parent settings, never deletes data and never force-stops anything. Errors stop without falling back to ordinary data. Close the preview normally with Close or Alt+F4. Add -PrepareOnly to inspect paths without starting Noted; a later launch creates another new trial. If script policy blocks execution, stop; do not bypass or change policy. This isolates startup data, not the operating system: do not explicitly open/import personal workspaces or enable integrations. See portable-release.md. Native Windows UI/profile behavior was not runtime-verified under the no-native-launch restriction.

Browse opens one left directory and pushes the document right. Selecting a folder reveals a second directory and its saved-link force graph. Deeper navigation shifts directories left; Back reverses the path. Curved rays, scrollable lists and folder customization remain on one continuous background. Opening a note closes the explorer to restore writing space. The graph reports its bounded displayed count, supports dragging, and stops when closed; reduced motion avoids animation. Narrow windows and large text reflow above the document. See sidebar-navigation.md for keyboard controls and verification.

Text formatting offers Custom color and Paragraph appearance for typeface, size, line height, spacing and named/hex paragraph backgrounds. Preview and Cancel keep the note unchanged; Apply and independent resets use editor Undo. Clear text formatting keeps links; Unlink removes a destination deliberately. Custom tables and quick 3x3 insert after selected prose without replacing its words. Appearance > Writing width is device-only and keeps free-placement content scrollable. Reading position survives width/window changes and Back/Forward. Authoring actions stay visible while options scroll. See help-and-shortcuts.md and overnight-editor-2026-11-12.md for current behavior and measured verification limits.

Ctrl P or View > Open note finds saved notes locally without changing dock visibility. Arrow keys and Enter navigate; Escape returns to writing. AI formatting shows the note and intended send scope before generation, with fresh consent for full document guides. See open-note.md and the November 6 session report.

Writing tools > Reading and annotations imports local PDF or text-only EPUB copies, highlights selectable passage text and saves comments, with reversible deletion and citation links into ordinary notes. Verified PDF matches are highlighted on the rendered page and in extracted text. Unsupported geometry falls back to extracted text; originals are never modified. No OCR, DRM/password support, imported scripting, EPUB styling/images or network resources. Sources and comments stay outside agent retrieval unless you explicitly insert their text into a note. Complete workspace backups include reading data. See reading.md and the included PDF.js/fflate license notices. Windows native reader UI remains a review target; generated headless browser and native storage checks are recorded separately.

Back/Forward and View > Note history restore this session's visits and reading positions. View > Go to heading searches the open note. View > Previous save compares one prior completed save and recovers a separate copy. Browse > Review notes follows the device's local day; Snooze lasts 24 hours. View > Help & shortcuts searches the local command reference, including the optional AI workflow, before a first note or account exists. Explicit AI jobs retain a visible route back to review after closing their dialog. See the included evening session and feature documents.

Workspace details offers checksummed backups and staged imports from exported Markdown folders, Obsidian vault copies and Logseq file graphs. Review the complete loss report before accepting. Originals remain archived; The developer-only SQLite adapter can publish supported static graphs privately; missing assets and unsupported graph features block it. It requires the source-project Python/Node adapter and is not the ordinary import screen. EDN/Mirror, generic attachment opening, source-app history and live transclusion are not supported. Keep your original export.

AI is optional. The local agent companion reads only explicitly selected saved folders or explicit formatting requests. Model inference in a connected Codex/ChatGPT client is hosted and subject to that account's limits. Private imports are excluded from all AI routes, including local embeddings, and require this matching privacy-aware build. There is no hosted-chat connection. The explicit Generate proposal button uses existing ChatGPT sign-in through official Codex; proposals require preview and acceptance. The optional local semantic model needs its separately installed pack; no model pack is bundled or downloaded automatically.

This is a developer alpha, not a certified public release. Real inexpensive-hardware acceptance, signed installer, final license/distribution choice, and hosted plugin/account setup remain pending. See the included verification and migration documents. No personal notes, profiles, credentials or agent policy are bundled.

Test-Portable.ps1 is included for archive integrity verification. From the extracted folder, run it with -Archive pointing to the original ZIP, keeping that ZIP's .sha256 sidecar beside it. The manifest and checksum detect corruption; this unsigned package does not provide publisher authentication.
'@
 $readme | Set-Content -LiteralPath (Join-Path $destination 'README.txt') -Encoding utf8
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Test-Portable.ps1') -Destination (Join-Path $destination 'Test-Portable.ps1')
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Start-IsolatedPreview.ps1') -Destination (Join-Path $destination 'Start-IsolatedPreview.ps1')
 foreach($name in @('ai-privacy.md','logseq-sqlite.md','ai-formatting.md','component-authoring.md','component-manifest.schema.json','schema-authoring.md','document-schema.schema.json','noted-document-v2.schema.json','migration-plan.md','milestone-verification.md','backup-restore.md','agent-integration.md','hosted-chat-setup.md','reference-benchmark.md','navigation-memory-soak.md','sidebar-goal.md','sidebar-navigation.md','sidebar-antislop-checks.md','open-note.md','improvement-session-2026-11-06.md','note-history.md','go-to-heading.md','review-notes.md','previous-save.md','reading-order-performance.md','help-and-shortcuts.md','evening-session-2026-11-06.md','evening-ui-checks.md','portable-release.md')){Copy-Item -LiteralPath (Join-Path $repoRoot ('docs\'+$name)) -Destination (Join-Path $destination $name)}
 Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\memory-investigation-2026-11-07.md') -Destination (Join-Path $destination 'memory-investigation-2026-11-07.md')
 Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\pdf-page-highlights.md') -Destination (Join-Path $destination 'pdf-page-highlights.md')
 Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\reading.md') -Destination (Join-Path $destination 'reading.md')
 Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\reading-pdfjs-LICENSE.txt') -Destination (Join-Path $destination 'reading-pdfjs-LICENSE.txt')
 Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\reading-fflate-LICENSE.txt') -Destination (Join-Path $destination 'reading-fflate-LICENSE.txt')
 Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\overnight-editor-2026-11-12.md') -Destination (Join-Path $destination 'overnight-editor-2026-11-12.md')
  Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\toolbox-and-editor-2026-11-12.md') -Destination (Join-Path $destination 'toolbox-and-editor-2026-11-12.md')
  Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\workspace-layout-2026-11-20.md') -Destination (Join-Path $destination 'workspace-layout-2026-11-20.md')
 $files=Get-ChildItem -LiteralPath $destination -File | ForEach-Object {@{path=$_.Name;bytes=$_.Length;sha256=(Get-NotedSha256 $_.FullName)}}
 @{formatVersion=1;previewIsolation='fresh-child-environment-v1';sourceCommit=$sourceCommit;createdAt=(Get-Date).ToUniversalTime().ToString('o');signed=$false;hardwareCertified=$false;files=@($files)} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $destination 'manifest.json') -Encoding utf8
 $zip=Join-Path $repoRoot ('output\Noted-'+$Label+'-'+$stamp+'-'+$sourceCommit.Substring(0,7)+'.zip')
 [IO.Compression.ZipFile]::CreateFromDirectory($destination,$zip,[IO.Compression.CompressionLevel]::Optimal,$true)
 $digest=Get-NotedSha256 $zip
 "$digest  $([IO.Path]::GetFileName($zip))" | Set-Content -LiteralPath ($zip+'.sha256') -Encoding ascii
 & (Join-Path $PSScriptRoot 'Test-Portable.ps1') -Archive $zip -ExpectedSourceCommit $sourceCommit
 @{path=$zip;sha256=$digest;sourceCommit=$sourceCommit} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $repoRoot 'output\portable-latest.json') -Encoding utf8
 Write-Output $zip
} finally {Pop-Location}
