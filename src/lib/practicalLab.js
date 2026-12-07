const labDocument = ({ title, testId, environment }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Sunrise Secure Lab · ${testId}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    padding: 32px;
    background: #F6F9F8;
    color: #0C3037;
    font: 14px/1.6 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .frame { max-width: 980px; margin: 0 auto; border: 1px solid #E2EAE7; border-radius: 14px; overflow: hidden; background: #FFFFFF; box-shadow: 0 1px 2px rgba(12, 48, 55, .04); }
  header { display: flex; justify-content: space-between; gap: 16px; padding: 14px 18px; border-bottom: 1px solid #E2EAE7; background: #FFFFFF; }
  header strong { color: #002F36; letter-spacing: .04em; }
  header span { color: #7B908F; font-size: 12px; }
  .body { padding: 24px; }
  h1 { margin: 0 0 8px; font: 600 28px/1.2 'Manrope', 'Inter', system-ui, sans-serif; letter-spacing: -.02em; color: #0C3037; }
  p { margin: 0 0 20px; color: #52696B; }
  .terminal { border: 1px solid #D5E0DC; border-radius: 10px; background: #0C3037; overflow: hidden; }
  .terminal-bar { padding: 9px 12px; border-bottom: 1px solid #2E3A47; background: #2E3A47; color: #D5E0DC; font-size: 11px; }
  .terminal-body { min-height: 260px; padding: 18px; color: #A9E6C9; }
  .prompt { color: #C9A227; }
  .muted { color: #AEB7C2; }
  input { width: 100%; margin-top: 8px; padding: 10px 12px; border: 1px solid #52696B; border-radius: 7px; background: #0C3037; color: #FFFFFF; font: inherit; }
  input::placeholder { color: #7B908F; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
  .chips span { padding: 5px 8px; border: 1px solid #E2EAE7; border-radius: 5px; background: #F6F9F8; color: #52696B; font-size: 11px; }
  .note { margin-top: 18px; padding: 12px 14px; border: 1px solid #E8D9AF; border-radius: 8px; background: #FAF5E6; color: #7C5D0E; font-size: 12px; }
</style>
</head>
<body>
  <div class="frame">
    <header><strong>SUNRISE SECURE LAB</strong><span>${testId} · ${environment}</span></header>
    <div class="body">
      <h1>${title}</h1>
      <p>This window is your practical working environment. Use it alongside the examination tab; switching tabs and returning to the exam is expected in practical mode.</p>
      <div class="terminal">
        <div class="terminal-bar">lab-shell · authorized session</div>
        <div class="terminal-body">
          <div class="muted">Connected to the practical range. Work through the tasks in the examination tab.</div>
          <div style="margin-top:18px"><span class="prompt">student@sunrise-lab:~$</span> <span id="echo"></span></div>
          <input id="command" autocomplete="off" spellcheck="false" placeholder="Type a command and press Enter to keep it in your session log" />
        </div>
      </div>
      <div class="chips"><span>Terminal</span><span>Command-line tools</span><span>Notes</span><span>Browser resources</span></div>
      <div class="note">Practical mode does not force full-screen and does not treat tab or page exits as violations by default. Copy/paste and right-click remain available unless faculty enable those restrictions in the security matrix.</div>
    </div>
  </div>
  <script>
    const input = document.getElementById('command')
    const echo = document.getElementById('echo')
    input?.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !input.value.trim()) return
      echo.textContent = input.value
      input.value = ''
    })
    input?.focus()
  </script>
</body>
</html>`

export function openPracticalLab({ title, testId, environment = 'Kali Linux' }) {
  const blob = new Blob([labDocument({ title, testId, environment })], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const win = window.open(url, '_blank')
  if (!win) {
    URL.revokeObjectURL(url)
    return false
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  return true
}
