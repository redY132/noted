param([switch]$PrepareOnly)
$ErrorActionPreference='Stop'
function Assert-PreviewDirectory([string]$Path){
 if($Path -notmatch '^[A-Za-z]:[\\/]'){throw 'PREVIEW_PATH_MUST_BE_ABSOLUTE_LOCAL'}
 $full=[IO.Path]::GetFullPath($Path);$cursor=$full
 while($cursor){$item=Get-Item -LiteralPath $cursor -Force -ErrorAction Stop;if(-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'PREVIEW_REDIRECTED_DIRECTORY'};$parent=[IO.Path]::GetDirectoryName($cursor.TrimEnd([char[]]'\/'));if($parent -eq $cursor){break};$cursor=$parent}
 return $full
}
function Get-PreviewDigest([string]$Path){$stream=[IO.File]::OpenRead($Path);$sha=[Security.Cryptography.SHA256]::Create();try{return ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose();$stream.Dispose()}}
function Assert-PreviewPackage([string]$PackageRoot){
 $root=Assert-PreviewDirectory $PackageRoot;$manifestPath=Join-Path $root 'manifest.json';$item=Get-Item -LiteralPath $manifestPath -Force
 if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.Length -gt 1048576){throw 'PREVIEW_MANIFEST_INVALID'}
 $manifest=Get-Content -LiteralPath $manifestPath -Raw|ConvertFrom-Json
 if($manifest.formatVersion -ne 1 -or $manifest.sourceCommit -notmatch '^[a-f0-9]{40}$' -or $manifest.previewIsolation -ne 'fresh-child-environment-v1' -or @($manifest.files).Count -gt 100){throw 'PREVIEW_MANIFEST_INVALID'}
 $seen=@{}
 foreach($file in $manifest.files){
  if($file.path -notmatch '^[a-zA-Z0-9][a-zA-Z0-9._-]*$' -or $seen.ContainsKey($file.path) -or $file.sha256 -notmatch '^[a-f0-9]{64}$'){throw 'PREVIEW_PAYLOAD_INVALID'}
  $seen[$file.path]=$true;$path=Join-Path $root $file.path;$payload=Get-Item -LiteralPath $path -Force
  if($payload.PSIsContainer -or ($payload.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $file.bytes -is [bool] -or $payload.Length -ne $file.bytes -or (Get-PreviewDigest $path) -ne $file.sha256){throw 'PREVIEW_PAYLOAD_MISMATCH'}
 }
 if(-not $seen.ContainsKey('noted.exe') -or -not $seen.ContainsKey('Start-IsolatedPreview.ps1')){throw 'PREVIEW_PAYLOAD_MISSING'}
 return @{root=$root;sourceCommit=$manifest.sourceCommit}
}
function Test-PreviewWebViewPolicy {
 foreach($hive in @([Microsoft.Win32.RegistryHive]::LocalMachine,[Microsoft.Win32.RegistryHive]::CurrentUser)){
  foreach($view in @([Microsoft.Win32.RegistryView]::Registry64,[Microsoft.Win32.RegistryView]::Registry32)){
   $base=$null;$key=$null
   try{$base=[Microsoft.Win32.RegistryKey]::OpenBaseKey($hive,$view);$key=$base.OpenSubKey('Software\Policies\Microsoft\Edge\WebView2');if($key -and ($key.ValueCount -gt 0 -or $key.SubKeyCount -gt 0)){return $true}}
   finally{if($key){$key.Dispose()};if($base){$base.Dispose()}}
  }
 }
 return $false
}
function Assert-PreviewWebViewPolicy([scriptblock]$Probe={Test-PreviewWebViewPolicy}){
 try{$configured=& $Probe}catch{throw 'PREVIEW_WEBVIEW_POLICY_CHECK_UNAVAILABLE'}
 if($configured){throw 'PREVIEW_WEBVIEW_POLICY_PRESENT_NO_LAUNCH'}
}
function New-IsolatedPreviewPlan([string]$PackageRoot,[string]$RunParent){
 $package=Assert-PreviewPackage $PackageRoot;$parent=Assert-PreviewDirectory $RunParent
 $run=Join-Path $parent ('noted-isolated-preview-'+[guid]::NewGuid().ToString('N'))
 New-Item -ItemType Directory -Path $run -ErrorAction Stop|Out-Null
 $paths=@{};foreach($name in @('preview-workspace','webview-profile','local-appdata','roaming-appdata','empty-codex-home','temp')){$path=Join-Path $run $name;New-Item -ItemType Directory -Path $path -ErrorAction Stop|Out-Null;$paths[$name]=Assert-PreviewDirectory $path}
 $info=New-Object Diagnostics.ProcessStartInfo;$info.FileName=Join-Path $package.root 'noted.exe';$info.WorkingDirectory=$package.root;$info.UseShellExecute=$false;$info.CreateNoWindow=$true
 foreach($key in @($info.EnvironmentVariables.Keys)){if($key -match '^(NOTED_|WEBVIEW2_|OPENAI_|CODEX_)'){$info.EnvironmentVariables.Remove($key)}}
 $info.EnvironmentVariables['NOTED_WORKSPACE']=$paths['preview-workspace'];$info.EnvironmentVariables['WEBVIEW2_USER_DATA_FOLDER']=$paths['webview-profile'];$info.EnvironmentVariables['NOTED_DISABLE_SUBSCRIPTION_RUNNER']='1';$info.EnvironmentVariables['CODEX_HOME']=$paths['empty-codex-home'];$info.EnvironmentVariables['LOCALAPPDATA']=$paths['local-appdata'];$info.EnvironmentVariables['APPDATA']=$paths['roaming-appdata'];$info.EnvironmentVariables['TEMP']=$paths['temp'];$info.EnvironmentVariables['TMP']=$paths['temp']
 $record=@{formatVersion=1;sourceCommit=$package.sourceCommit;run=$run;workspace=$paths['preview-workspace'];webviewProfile=$paths['webview-profile'];generationDisabled=$true}
 $record|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $run 'preview-launch.json') -Encoding utf8
 return @{startInfo=$info;record=$record}
}
if($MyInvocation.InvocationName -ne '.'){
 if(-not $PrepareOnly){Assert-PreviewWebViewPolicy}
 $plan=New-IsolatedPreviewPlan $PSScriptRoot ([IO.Path]::GetTempPath())
 if($PrepareOnly){$plan.record|ConvertTo-Json;return}
 $process=[Diagnostics.Process]::Start($plan.startInfo)
 if(-not $process){throw 'PREVIEW_START_FAILED_NO_FALLBACK'}
 try{Write-Output ('Isolated Noted preview PID: '+$process.Id);$plan.record|ConvertTo-Json;Write-Output 'Close the Noted preview normally (Close or Alt+F4). Its trial files are retained; nothing is deleted.'}finally{$process.Dispose()}
}
