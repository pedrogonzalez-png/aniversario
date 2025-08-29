# Site AMD — Escolha de Produtos

- **Stack:** Node.js (Express) + SQLite + Socket.IO + Nodemailer
- **Fluxo:** usuário se identifica → vê lista → confirma → item some p/ todos → e‑mail enviado.

## Rodar local

```bash
npm install
cp .env.example .env
# edite .env com suas credenciais SMTP
npm run db:init
npm start
```

Abra http://localhost:3000.

## Implantar

- **Render/Railway**: criar serviço Node, adicionar variáveis do `.env`, ativar WebSockets (padrão). Subir repositório Git.
- **Banco**: SQLite funciona em disco (persista volume). Para escalonar, troque por Postgres.

## Personalização

- Cores em `public/styles.css` (variáveis `--accent`, `--bg`, etc.).
- Produtos iniciais em `db.js`.

## Segurança

- Identificação é simples (nome/e‑mail). Para login real, use OAuth/Senha + sessions.
- API `/api/reset` é só para **demo** — remova em produção.
