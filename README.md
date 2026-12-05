# Piper TSA Meeting Agendas

Live site: https://stephan-brumbaugh.github.io/piper-tsa/

- `index.html` – the agenda page (newest meeting first, archive on the side).
- `agendas.json` – all agenda content. The site reads this file.
- `suggest.html` – students suggest agenda items (no login). Suggestions wait for approval.
- `advisor.html` – advisor page (passcode) to approve or reject suggestions. Not linked from the site.
- `edit.html` – full agenda editor (passcode).
- `apps-script/Code.gs` – Google Apps Script helper that holds the GitHub token and passcode, stores pending suggestions, and saves to `agendas.json`.
- `config.js` – the Apps Script web app URL.

In `agendas.json`, wrap words in `**double stars**` to make them bold in the "what students should do" line.
