$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'Start-IsolatedPreview.ps1')
$root=Join-Path ([IO.Path]::GetTempPath()) ('noted-preview-launcher-fixture-'+[guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $root|Out-Null
$package=Join-Path $root 'package with spaces';$runs=Join-Path $root 'runs';New-Item -ItemType Directory -Path $package,$runs|Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Start-IsolatedPreview.ps1') -Destination $package
Set-Content -LiteralPath (Join-Path $package 'noted.exe') -Value 'Inert synthetic payload; never launch this file.' -Encoding ascii
$files=@('noted.exe','Start-IsolatedPreview.ps1')|ForEach-Object {$p=Join-Path $package $_;@{path=$_;bytes=(Get-Item -LiteralPath $p).Length;sha256=(Get-PreviewDigest $p)}}
$manifest=@{formatVersion=1;sourceCommit=('a'*40);previewIsolation='fresh-child-environment-v1';files=@($files)}
function Save-Manifest {$manifest|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $package 'manifest.json') -Encoding utf8}
Save-Manifest
$checks=[Collections.Generic.List[string]]::new()
function Check([string]$Name,[bool]$Passed){if(-not $Passed){throw $Name};$checks.Add($Name)}
function Refuses([string]$Name,[scriptblock]$Action){$before=@(Get-ChildItem -LiteralPath $runs).Count;$errorCode=$null;try{& $Action|Out-Null}catch{$errorCode=$_.Exception.Message};Check $Name ($null -ne $errorCode -and @(Get-ChildItem -LiteralPath $runs).Count -eq $before)}
$sentinel=Join-Path $root 'untouched.txt';Set-Content -LiteralPath $sentinel -Value 'Generated sentinel.' -Encoding ascii;$digest=Get-PreviewDigest $sentinel
$keys=@('NOTED_WORKSPACE','WEBVIEW2_USER_DATA_FOLDER','WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS','OPENAI_API_KEY','OPENAI_API_BASE','CODEX_ACCESS_TOKEN','NOTED_MODEL_PACK');$old=@{}
try{
 foreach($key in $keys){$old[$key]=[Environment]::GetEnvironmentVariable($key,'Process');[Environment]::SetEnvironmentVariable($key,'generated-parent-sentinel','Process')}
 $plan=New-IsolatedPreviewPlan $package $runs;$next=New-IsolatedPreviewPlan $package $runs;$info=$plan.startInfo
 Check 'fresh runs never reuse workspace or profile' ($plan.record.run -ne $next.record.run -and $plan.record.workspace -ne $next.record.workspace -and $plan.record.webviewProfile -ne $next.record.webviewProfile)
 Check 'child workspace and profile are distinct new directories' ($info.EnvironmentVariables['NOTED_WORKSPACE'] -eq $plan.record.workspace -and $info.EnvironmentVariables['WEBVIEW2_USER_DATA_FOLDER'] -eq $plan.record.webviewProfile -and $plan.record.workspace -ne $plan.record.webviewProfile -and @(Get-ChildItem -LiteralPath $plan.record.workspace).Count -eq 0)
 Check 'exact checksummed executable and working directory only' ($info.FileName -eq (Join-Path $package 'noted.exe') -and $info.WorkingDirectory -eq $package -and -not $info.UseShellExecute -and $info.CreateNoWindow)
 Check 'runner disabled and account home empty' ($info.EnvironmentVariables['NOTED_DISABLE_SUBSCRIPTION_RUNNER'] -eq '1' -and $info.EnvironmentVariables['CODEX_HOME'].StartsWith($plan.record.run+'\') -and @(Get-ChildItem -LiteralPath $info.EnvironmentVariables['CODEX_HOME']).Count -eq 0)
 Check 'child credentials model paths and browser arguments removed' (-not $info.EnvironmentVariables.ContainsKey('OPENAI_API_KEY') -and -not $info.EnvironmentVariables.ContainsKey('OPENAI_API_BASE') -and -not $info.EnvironmentVariables.ContainsKey('CODEX_ACCESS_TOKEN') -and -not $info.EnvironmentVariables.ContainsKey('NOTED_MODEL_PACK') -and -not $info.EnvironmentVariables.ContainsKey('WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'))
 Check 'parent environment untouched' (($keys|Where-Object {[Environment]::GetEnvironmentVariable($_,'Process') -ne 'generated-parent-sentinel'}).Count -eq 0)
 Check 'roaming local and temporary state inside run' (($info.EnvironmentVariables['APPDATA'],$info.EnvironmentVariables['LOCALAPPDATA'],$info.EnvironmentVariables['TEMP'],$info.EnvironmentVariables['TMP']|Where-Object {-not $_.StartsWith($plan.record.run+'\')}).Count -eq 0)
 $probe=Join-Path $root 'generated child probe.ps1'
 $probeCode=@('param([string]$ExpectedWorkspace,[string]$ExpectedProfile)','$ErrorActionPreference="Stop"','if($env:NOTED_WORKSPACE -ne $ExpectedWorkspace -or $env:WEBVIEW2_USER_DATA_FOLDER -ne $ExpectedProfile -or $env:NOTED_DISABLE_SUBSCRIPTION_RUNNER -ne "1" -or $env:OPENAI_API_KEY -or $env:CODEX_ACCESS_TOKEN){throw "CHILD_ENVIRONMENT_MISMATCH"}','Set-Content -LiteralPath (Join-Path $ExpectedWorkspace "synthetic-child.txt") -Value "Generated child only." -Encoding ascii','@{passed=$true;syntheticOnly=$true}|ConvertTo-Json -Compress') -join [Environment]::NewLine
 Set-Content -LiteralPath $probe -Value $probeCode -Encoding utf8
 $info.FileName=(Get-Process -Id $PID).Path;$info.Arguments='-NoProfile -NonInteractive -File "'+$probe+'" -ExpectedWorkspace "'+$plan.record.workspace+'" -ExpectedProfile "'+$plan.record.webviewProfile+'"';$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true
 $child=[Diagnostics.Process]::Start($info);if(-not $child.WaitForExit(10000)){throw 'SYNTHETIC_CHILD_PENDING_NO_FORCE_STOP'};$stdout=$child.StandardOutput.ReadToEnd();$stderr=$child.StandardError.ReadToEnd();Check 'real inert child receives isolated environment with spaced paths' ($child.ExitCode -eq 0 -and ($stdout|ConvertFrom-Json).passed -and -not $stderr -and (Test-Path -LiteralPath (Join-Path $plan.record.workspace 'synthetic-child.txt')));$child.Dispose()
}finally{foreach($key in $keys){[Environment]::SetEnvironmentVariable($key,$old[$key],'Process')}}
Refuses 'relative package rejected without creating run' {New-IsolatedPreviewPlan '.' $runs}
Refuses 'relative parent rejected without fallback' {New-IsolatedPreviewPlan $package '.'}
Refuses 'missing parent rejected without fallback' {New-IsolatedPreviewPlan $package (Join-Path $root 'absent')}
Refuses 'file parent rejected without fallback' {New-IsolatedPreviewPlan $package $sentinel}
$manifest.previewIsolation='unknown';Save-Manifest;Refuses 'unsupported isolation marker rejected' {New-IsolatedPreviewPlan $package $runs};$manifest.previewIsolation='fresh-child-environment-v1';Save-Manifest
$manifest.files[0].sha256='0'*64;Save-Manifest;Refuses 'changed payload rejected before preparation' {New-IsolatedPreviewPlan $package $runs};$manifest.files[0].sha256=Get-PreviewDigest (Join-Path $package 'noted.exe');Save-Manifest
$original=$manifest.files[0].path;$manifest.files[0].path='../untouched.txt';Save-Manifest;Refuses 'escaping payload rejected' {New-IsolatedPreviewPlan $package $runs};$manifest.files[0].path=$original;Save-Manifest
$link=Join-Path $root 'generated parent junction';New-Item -ItemType Junction -Path $link -Target $runs|Out-Null;Refuses 'redirected parent rejected' {New-IsolatedPreviewPlan $package $link}
Assert-PreviewWebViewPolicy {return $false};Check 'clear synthetic policy probe permits launch preparation' $true
Refuses 'configured WebView policy refuses without state or fallback' {Assert-PreviewWebViewPolicy {return $true}}
Refuses 'unreadable WebView policy refuses without state or fallback' {Assert-PreviewWebViewPolicy {throw 'synthetic unreadable policy'}}
Check 'unrelated generated sentinel retained unchanged' ((Get-PreviewDigest $sentinel) -eq $digest)
$hostExe=(Get-Process -Id $PID).Path;$prepare=New-Object Diagnostics.ProcessStartInfo;$prepare.FileName=$hostExe;$prepare.UseShellExecute=$false;$prepare.CreateNoWindow=$true;$prepare.RedirectStandardOutput=$true;$prepare.RedirectStandardError=$true;$prepare.Arguments='-NoProfile -NonInteractive -File "'+(Join-Path $package 'Start-IsolatedPreview.ps1')+'" -PrepareOnly'
$child=[Diagnostics.Process]::Start($prepare);if(-not $child.WaitForExit(10000)){throw 'PREPARE_ONLY_CHILD_PENDING_NO_FORCE_STOP'};$stdout=$child.StandardOutput.ReadToEnd();$stderr=$child.StandardError.ReadToEnd();Check 'PrepareOnly succeeds without executing inert noted payload' ($child.ExitCode -eq 0 -and ($stdout|ConvertFrom-Json).generationDisabled -and -not $stderr);$child.Dispose()
@{passed=$true;syntheticOnly=$true;nativeNotedLaunched=$false;checks=@($checks);cases=$checks.Count;fixtureRoot=$root}|ConvertTo-Json -Compress
