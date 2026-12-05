# fdc-upload

Página estática de envio de arquivos (login por link mágico + arrastar e soltar) para um projeto Supabase.

- O arquivo `index.html` contém apenas a URL do projeto e a chave publicável (públicas por design).
- O acesso é controlado por políticas de Row Level Security no Supabase: só e-mails autorizados entram e cada pessoa vê apenas os próprios arquivos.
- Nenhum dado é armazenado neste repositório.

Hospedado via GitHub Pages (branch `main`, pasta raiz).
