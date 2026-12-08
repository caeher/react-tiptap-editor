$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$manifest = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$output = Join-Path $root 'validation'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$workspace = Join-Path ([System.IO.Path]::GetTempPath()) ("tiptap-package-smoke-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $workspace -Force | Out-Null
$npmCache = Join-Path ([System.IO.Path]::GetTempPath()) 'react-tiptap-editor-package-smoke-cache'
New-Item -ItemType Directory -Path $npmCache -Force | Out-Null
$utf8 = [System.Text.UTF8Encoding]::new($false)

function Write-Utf8File([string]$path, [string]$content) {
  [System.IO.File]::WriteAllText($path, $content, $utf8)
}

function Read-LastJsonLine($lines, [string]$description) {
  $line = @($lines | ForEach-Object { "$_" } | Where-Object { $_.Trim().StartsWith('{') } | Select-Object -Last 1)
  if (-not $line) { throw "$description did not print its JSON result." }
  return ($line[0] | ConvertFrom-Json)
}

Write-Host 'Packing the built library...'
$packLines = & npm pack --silent --ignore-scripts --json --cache $npmCache --pack-destination $workspace
if ($LASTEXITCODE -ne 0) { throw "npm pack failed: $([string]::Join([Environment]::NewLine, $packLines))" }
$packed = ([string]::Join([Environment]::NewLine, $packLines)) | ConvertFrom-Json
$tarball = Join-Path $workspace $packed[0].filename
$rootBundle = [System.IO.File]::ReadAllText((Join-Path $root 'dist/index.js')) + [System.IO.File]::ReadAllText((Join-Path $root 'dist/index.cjs'))
if ([regex]::IsMatch($rootBundle, '(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*["''](?:katex|smiles-drawer)(?:/[^"'']*)?["'']')) { throw 'The package root statically imports KaTeX or SmilesDrawer.' }
$diagramEnginePattern = '(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*["''](?:mermaid|dompurify)(?:/[^"'']*)?["'']'
if ([regex]::IsMatch($rootBundle, $diagramEnginePattern)) { throw 'The package root statically imports Mermaid or DOMPurify.' }
$citationEnginePattern = '(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*["''](?:@citation-js/[^"'']+|citeproc)(?:/[^"'']*)?["'']'
if ([regex]::IsMatch($rootBundle, $citationEnginePattern)) { throw 'The package root statically imports Citation.js or citeproc.' }
$packedPaths = @($packed[0].files | ForEach-Object { $_.path })
foreach ($requiredPath in @('dist/plugins/math.js', 'dist/plugins/math.css', 'dist/plugins/math.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The math tarball is missing $requiredPath." }
}
foreach ($requiredPath in @('dist/plugins/chemistry.js', 'dist/plugins/chemistry.css', 'dist/plugins/chemistry.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The chemistry tarball is missing $requiredPath." }
}
foreach ($requiredPath in @('dist/plugins/diagrams.js', 'dist/plugins/diagrams.cjs', 'dist/plugins/diagrams.css', 'dist/plugins/diagrams.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The diagrams tarball is missing $requiredPath." }
}
foreach ($requiredPath in @('dist/plugins/citations.js', 'dist/plugins/citations.css', 'dist/plugins/citations.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The citations tarball is missing $requiredPath." }
}
foreach ($requiredPath in @('dist/plugins/footnotes.js', 'dist/plugins/footnotes.css', 'dist/plugins/footnotes.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The footnotes tarball is missing $requiredPath." }
}
foreach ($requiredPath in @('dist/plugins/cross-references.js', 'dist/plugins/cross-references.css', 'dist/plugins/cross-references.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The cross-references tarball is missing $requiredPath." }
}
foreach ($requiredPath in @('dist/plugins/toc.js', 'dist/plugins/toc.cjs', 'dist/plugins/toc.css', 'dist/plugins/toc.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The TOC tarball is missing $requiredPath." }
}
foreach ($requiredPath in @('dist/plugins/callouts.js', 'dist/plugins/callouts.cjs', 'dist/plugins/callouts.css', 'dist/plugins/callouts.d.ts')) {
  if ($packedPaths -notcontains $requiredPath) { throw "The callouts tarball is missing $requiredPath." }
}
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/math.css')).Contains('.te-math-node')) { throw 'The packaged math stylesheet is missing its editor styles.' }
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/chemistry.css')).Contains('.te-chemistry-node')) { throw 'The packaged chemistry stylesheet is missing its editor styles.' }
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/diagrams.css')).Contains('.te-diagram-node')) { throw 'The packaged diagrams stylesheet is missing its editor styles.' }
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/citations.css')).Contains('.te-citation-node')) { throw 'The packaged citations stylesheet is missing its editor styles.' }
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/footnotes.css')).Contains('.te-footnote-reference')) { throw 'The packaged footnotes stylesheet is missing its editor styles.' }
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/cross-references.css')).Contains('.te-cross-reference')) { throw 'The packaged cross-references stylesheet is missing its editor styles.' }
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/toc.css')).Contains('.te-table-of-contents')) { throw 'The packaged TOC stylesheet is missing its editor styles.' }
if (-not [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/callouts.css')).Contains('.te-callout')) { throw 'The packaged callouts stylesheet is missing its editor styles.' }
if (-not (Test-Path (Join-Path $root 'node_modules/katex/dist/katex.min.css')) -or -not (Test-Path (Join-Path $root 'node_modules/katex/dist/fonts/KaTeX_Main-Regular.woff2'))) { throw 'The explicit KaTeX stylesheet or its font assets cannot be resolved.' }
$results = @()

foreach ($major in @(18, 19)) {
  $consumer = Join-Path $workspace "react-$major"
  New-Item -ItemType Directory -Path $consumer -Force | Out-Null
  $dependencies = [ordered]@{}
  $dependencies[$manifest.name] = "file:$($tarball.Replace('\', '/'))"
  $dependencies.react = "$major"
  $dependencies['react-dom'] = "$major"
  $dependencies['@types/react'] = "$major"
  $dependencies['@types/react-dom'] = "$major"
  $dependencies.typescript = $manifest.devDependencies.typescript
  $dependencies.jsdom = $manifest.devDependencies.jsdom
  $consumerManifest = [ordered]@{ private = $true; type = 'module'; dependencies = $dependencies }
  Write-Utf8File (Join-Path $consumer 'package.json') ($consumerManifest | ConvertTo-Json -Depth 10)

  Push-Location $consumer
  try {
    Write-Host "Installing isolated React $major consumer..."
    $installOutput = & npm install --ignore-scripts --no-audit --no-fund --cache $npmCache 2>&1
    if ($LASTEXITCODE -ne 0) { throw "npm install for React $major failed: $([string]::Join([Environment]::NewLine, $installOutput))" }

    Copy-Item (Join-Path $root 'scripts/package-traditional.mjs') (Join-Path $consumer 'traditional.mjs')
    Copy-Item (Join-Path $root 'scripts/package-cjs-consumer.cjs') (Join-Path $consumer 'commonjs.cjs')
    Copy-Item (Join-Path $root 'scripts/package-consumer.mjs') (Join-Path $consumer 'streaming.mjs')
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $traditionalOutput = & node traditional.mjs 2>&1
    $traditionalExitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorActionPreference
    if ($traditionalExitCode -ne 0) { throw "React $major traditional ESM/CJS smoke failed: $([string]::Join([Environment]::NewLine, $traditionalOutput))" }
    $traditional = Read-LastJsonLine $traditionalOutput "React $major traditional smoke"
    Write-Utf8File (Join-Path $consumer 'math-route.mjs') "import { mathPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/math';`nconst plugin = mathPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $mathRouteOutput = & node math-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major math route consumer failed: $([string]::Join([Environment]::NewLine, $mathRouteOutput))" }
    $mathRoute = Read-LastJsonLine $mathRouteOutput "React $major math route consumer"
    if ($mathRoute.plugin -ne 'math' -or $mathRoute.route -ne 'math') { throw "React $major math route failed without rendering." }
    Write-Utf8File (Join-Path $consumer 'chemistry-route.mjs') "import { chemistryPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/chemistry';`nconst plugin = chemistryPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $chemistryRouteOutput = & node chemistry-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major chemistry route consumer failed without the optional peer: $([string]::Join([Environment]::NewLine, $chemistryRouteOutput))" }
    $chemistryRoute = Read-LastJsonLine $chemistryRouteOutput "React $major chemistry route consumer"
    if ($chemistryRoute.plugin -ne 'chemistry' -or $chemistryRoute.route -ne 'chemistry') { throw "The chemistry route did not load without SmilesDrawer." }
    Write-Utf8File (Join-Path $consumer 'diagrams-route.mjs') "import { diagramsPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/diagrams';`nconst plugin = diagramsPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $diagramsRouteOutput = & node diagrams-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major diagrams ESM route failed without its optional renderer peers: $([string]::Join([Environment]::NewLine, $diagramsRouteOutput))" }
    $diagramsRoute = Read-LastJsonLine $diagramsRouteOutput "React $major diagrams ESM route consumer"
    if ($diagramsRoute.plugin -ne 'diagrams' -or $diagramsRoute.route -ne 'diagrams') { throw "The diagrams ESM route did not load without Mermaid or DOMPurify." }
    Write-Utf8File (Join-Path $consumer 'diagrams-route.cjs') "const { diagramsPlugin, PLUGIN_ID } = require('$($manifest.name)/plugins/diagrams');`nconst plugin = diagramsPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $diagramsCommonJsOutput = & node diagrams-route.cjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major diagrams CommonJS route failed without its optional renderer peers: $([string]::Join([Environment]::NewLine, $diagramsCommonJsOutput))" }
    $diagramsCommonJsRoute = Read-LastJsonLine $diagramsCommonJsOutput "React $major diagrams CommonJS route consumer"
    if ($diagramsCommonJsRoute.plugin -ne 'diagrams' -or $diagramsCommonJsRoute.route -ne 'diagrams') { throw "The diagrams CommonJS route did not load without Mermaid or DOMPurify." }
    $diagramsEsm = [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/diagrams.js'))
    $diagramsCjs = [System.IO.File]::ReadAllText((Join-Path $root 'dist/plugins/diagrams.cjs'))
    foreach ($engine in @('mermaid', 'dompurify')) {
      $lazyImportPattern = 'import\(\s*["'']__ENGINE__["'']\s*\)'.Replace('__ENGINE__', [regex]::Escape($engine))
      if (-not [regex]::IsMatch($diagramsEsm, $lazyImportPattern) -or -not [regex]::IsMatch($diagramsCjs, $lazyImportPattern)) {
        throw "The diagrams ESM and CommonJS routes must keep $engine as a lazy import."
      }
    }
    Write-Utf8File (Join-Path $consumer 'citations-route.mjs') "import { citationsPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/citations';`nconst plugin = citationsPlugin({source:'embedded'});`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $citationsRouteOutput = & node citations-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major citations route consumer failed without optional peers: $([string]::Join([Environment]::NewLine, $citationsRouteOutput))" }
    $citationsRoute = Read-LastJsonLine $citationsRouteOutput "React $major citations route consumer"
    if ($citationsRoute.plugin -ne 'citations' -or $citationsRoute.route -ne 'citations') { throw "The citations route did not load without optional peers." }
    Write-Utf8File (Join-Path $consumer 'footnotes-route.mjs') "import { footnotesPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/footnotes';`nconst plugin = footnotesPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $footnotesRouteOutput = & node footnotes-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major footnotes route consumer failed: $([string]::Join([Environment]::NewLine, $footnotesRouteOutput))" }
    $footnotesRoute = Read-LastJsonLine $footnotesRouteOutput "React $major footnotes route consumer"
    if ($footnotesRoute.plugin -ne 'footnotes' -or $footnotesRoute.route -ne 'footnotes') { throw "The footnotes route did not load." }
    Write-Utf8File (Join-Path $consumer 'cross-references-route.mjs') "import { crossReferencesPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/cross-references';`nconst plugin = crossReferencesPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $crossReferencesRouteOutput = & node cross-references-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major cross-references route consumer failed: $([string]::Join([Environment]::NewLine, $crossReferencesRouteOutput))" }
    $crossReferencesRoute = Read-LastJsonLine $crossReferencesRouteOutput "React $major cross-references route consumer"
    if ($crossReferencesRoute.plugin -ne 'cross-references' -or $crossReferencesRoute.route -ne 'cross-references') { throw "The cross-references route did not load." }
    Write-Utf8File (Join-Path $consumer 'toc-route.mjs') "import { tocPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/toc';`nconst plugin = tocPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID, requires: plugin.requires }));`n"
    $tocRouteOutput = & node toc-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major TOC route consumer failed: $([string]::Join([Environment]::NewLine, $tocRouteOutput))" }
    $tocRoute = Read-LastJsonLine $tocRouteOutput "React $major TOC route consumer"
    if ($tocRoute.plugin -ne 'toc' -or $tocRoute.route -ne 'toc' -or $tocRoute.requires[0] -ne 'cross-references') { throw "The TOC route did not load or declare its cross-reference dependency." }
    Write-Utf8File (Join-Path $consumer 'toc-route.cjs') "const { tocPlugin, PLUGIN_ID } = require('$($manifest.name)/plugins/toc');`nconst plugin = tocPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $tocCommonJsOutput = & node toc-route.cjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major TOC CommonJS route consumer failed: $([string]::Join([Environment]::NewLine, $tocCommonJsOutput))" }
    $tocCommonJsRoute = Read-LastJsonLine $tocCommonJsOutput "React $major TOC CommonJS route consumer"
    if ($tocCommonJsRoute.plugin -ne 'toc' -or $tocCommonJsRoute.route -ne 'toc') { throw "The TOC CommonJS route did not load." }
    Write-Utf8File (Join-Path $consumer 'callouts-route.mjs') "import { calloutsPlugin, PLUGIN_ID } from '$($manifest.name)/plugins/callouts';`nconst plugin = calloutsPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $calloutsRouteOutput = & node callouts-route.mjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major callouts route consumer failed: $([string]::Join([Environment]::NewLine, $calloutsRouteOutput))" }
    $calloutsRoute = Read-LastJsonLine $calloutsRouteOutput "React $major callouts route consumer"
    if ($calloutsRoute.plugin -ne 'callouts' -or $calloutsRoute.route -ne 'callouts') { throw "The callouts route did not load." }
    Write-Utf8File (Join-Path $consumer 'callouts-route.cjs') "const { calloutsPlugin, PLUGIN_ID } = require('$($manifest.name)/plugins/callouts');`nconst plugin = calloutsPlugin();`nconsole.log(JSON.stringify({ plugin: plugin.id, route: PLUGIN_ID }));`n"
    $calloutsCommonJsOutput = & node callouts-route.cjs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major callouts CommonJS route consumer failed: $([string]::Join([Environment]::NewLine, $calloutsCommonJsOutput))" }
    $calloutsCommonJsRoute = Read-LastJsonLine $calloutsCommonJsOutput "React $major callouts CommonJS route consumer"
    if ($calloutsCommonJsRoute.plugin -ne 'callouts' -or $calloutsCommonJsRoute.route -ne 'callouts') { throw "The callouts CommonJS route did not load." }
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $commonJsOutput = & node commonjs.cjs 2>&1
    $commonJsExitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorActionPreference
    if ($commonJsExitCode -ne 0) { throw "React $major CommonJS consumer failed: $([string]::Join([Environment]::NewLine, $commonJsOutput))" }
    $commonJs = Read-LastJsonLine $commonJsOutput "React $major CommonJS consumer"
    if (-not $commonJs.commonJS -or -not $commonJs.dynamicImport -or -not $commonJs.chemistryRoute) { throw "React $major CommonJS consumer did not load its dynamic renderer or chemistry route." }
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $streamingOutput = & node streaming.mjs 2>&1
    $streamingExitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorActionPreference
    if ($streamingExitCode -ne 0) { throw "React $major streaming smoke failed: $([string]::Join([Environment]::NewLine, $streamingOutput))" }
    $streaming = Read-LastJsonLine $streamingOutput "React $major streaming smoke"

    $packageName = $manifest.name
    $consumerTypeScript = @"
import { Editor, ContentEditorPreview, type EditorProps } from '$packageName';
import { PLUGIN_ID as mathPlugin, mathPlugin as createMathPlugin, type EditorPlugin as MathPlugin, type MathPluginOptions } from '$packageName/plugins/math';
import { PLUGIN_ID as chemistryPlugin, chemistryPlugin as createChemistryPlugin, type EditorPlugin as ChemistryPlugin, type ChemistryPluginOptions } from '$packageName/plugins/chemistry';
import { PLUGIN_ID as diagramsPlugin, type EditorPlugin as DiagramsPlugin } from '$packageName/plugins/diagrams';
import { PLUGIN_ID as citationsPlugin, type EditorPlugin as CitationsPlugin } from '$packageName/plugins/citations';
import { citationsPlugin as createCitationsPlugin, type CitationPluginOptions } from '$packageName/plugins/citations';
import { PLUGIN_ID as footnotesPlugin, type EditorPlugin as FootnotesPlugin } from '$packageName/plugins/footnotes';
import { footnotesPlugin as createFootnotesPlugin } from '$packageName/plugins/footnotes';
import { PLUGIN_ID as figuresPlugin, type EditorPlugin as FiguresPlugin } from '$packageName/plugins/figures';
import { PLUGIN_ID as crossReferencesPlugin, type EditorPlugin as CrossReferencesPlugin } from '$packageName/plugins/cross-references';
import { PLUGIN_ID as tocPlugin, tocPlugin as createTocPlugin, type EditorPlugin as TocPlugin } from '$packageName/plugins/toc';
import { PLUGIN_ID as calloutsPlugin, calloutsPlugin as createCalloutsPlugin, type EditorPlugin as CalloutsPlugin } from '$packageName/plugins/callouts';
import { StreamingContentPreview, StreamingEditorFlow, createStreamingSession, createStreamingInsertion, useStreamingSession, useStreamingHandoff, inspectStreamingMarkdown, STREAMING_COMPATIBILITY_MATRIX, type StreamingInsertionOptions } from '$packageName/streaming';
import '$packageName/style';
import '$packageName/streaming/style';
import '$packageName/plugins/math/style';
import '$packageName/plugins/chemistry/style';
import '$packageName/plugins/diagrams/style';
import '$packageName/plugins/citations/style';
import '$packageName/plugins/footnotes/style';
import '$packageName/plugins/figures/style';
import '$packageName/plugins/cross-references/style';
import '$packageName/plugins/toc/style';
import '$packageName/plugins/callouts/style';
const props: EditorProps = {content:'hello'};
const pluginContracts: Array<[string, MathPlugin | ChemistryPlugin | DiagramsPlugin | CitationsPlugin | FootnotesPlugin | FiguresPlugin | CrossReferencesPlugin | TocPlugin | CalloutsPlugin]> = [];
const mathOptions: MathPluginOptions = { macros: { '\\RR': '\\mathbb{R}' } };
const mathInstance: MathPlugin = createMathPlugin(mathOptions);
const chemistryOptions: ChemistryPluginOptions = { structures: true, renderer: 'canvas', maxInputLength: 20000 };
const chemistryInstance: ChemistryPlugin = createChemistryPlugin(chemistryOptions);
const citationsOptions: CitationPluginOptions = { source: 'embedded' };
const citationsInstance: CitationsPlugin = createCitationsPlugin(citationsOptions);
const footnotesInstance: FootnotesPlugin = createFootnotesPlugin();
const tocInstance: TocPlugin = createTocPlugin();
const calloutsInstance: CalloutsPlugin = createCalloutsPlugin();
const routeIds = [mathPlugin, chemistryPlugin, diagramsPlugin, citationsPlugin, footnotesPlugin, figuresPlugin, crossReferencesPlugin, tocPlugin, calloutsPlugin];
const controller = createStreamingSession();
const element = <><Editor {...props}/><ContentEditorPreview content="hello"/><StreamingContentPreview session={controller.getState()}/></>;
export {element, pluginContracts, routeIds, mathInstance, chemistryInstance, citationsInstance, footnotesInstance, calloutsInstance, StreamingEditorFlow, createStreamingInsertion, useStreamingSession, useStreamingHandoff, inspectStreamingMarkdown, STREAMING_COMPATIBILITY_MATRIX};
export type {StreamingInsertionOptions};
"@
    Write-Utf8File (Join-Path $consumer 'consumer.tsx') $consumerTypeScript
    $tsconfig = @{ compilerOptions = @{ target = 'ES2023'; module = 'ESNext'; moduleResolution = 'Bundler'; jsx = 'react-jsx'; strict = $true; skipLibCheck = $true; noEmit = $true }; include = @('consumer.tsx') }
    Write-Utf8File (Join-Path $consumer 'tsconfig.json') ($tsconfig | ConvertTo-Json -Depth 10)
    $typeOutput = & (Join-Path $consumer 'node_modules/.bin/tsc.cmd') --noEmit 2>&1
    if ($LASTEXITCODE -ne 0) { throw "React $major type consumer failed: $([string]::Join([Environment]::NewLine, $typeOutput))" }

    $result = [ordered]@{}
    foreach ($source in @($traditional, $commonJs, $streaming)) {
      foreach ($property in $source.PSObject.Properties) { $result[$property.Name] = $property.Value }
    }
    $result.types = $true
    $result.publicStyles = $true
    $result.diagramsRoute = $true
    $result.diagramsCommonJSRoute = $true
    $result.tocRoute = $true
    $result.tocCommonJSRoute = $true
    $result.calloutsRoute = $true
    $result.calloutsCommonJSRoute = $true
    $results += [pscustomobject]$result
    $report = [ordered]@{ generatedAt = [DateTime]::UtcNow.ToString('o'); node = (& node --version); tarball = $packed[0].filename; results = $results }
    Write-Utf8File (Join-Path $output 'package-smoke.json') (($report | ConvertTo-Json -Depth 20) + [Environment]::NewLine)
    Write-Host "React ${major}: ESM/CJS package, streaming, plugin routes, styles, and type declarations passed."
  }
  finally {
    Pop-Location
  }
}

$report = [ordered]@{ generatedAt = [DateTime]::UtcNow.ToString('o'); node = (& node --version); tarball = $packed[0].filename; results = $results }
Write-Utf8File (Join-Path $output 'package-smoke.json') (($report | ConvertTo-Json -Depth 20) + [Environment]::NewLine)
Write-Host "Consumer fixtures retained at $workspace"
