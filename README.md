# fdc-upload

Página estática de envio de arquivos (login por código no e-mail + arrastar e soltar) para um projeto Supabase.

- O arquivo `envio.js` contém apenas a URL do projeto e a chave publicável (públicas por design).
- O acesso é controlado por políticas de Row Level Security no Supabase: só e-mails autorizados entram e cada pessoa vê apenas os próprios arquivos.
- A sessão fica só na aba aberta. Sem scripts de terceiros: a biblioteca do Supabase vem de `painel/vendor/`.
- Nenhum dado é armazenado neste repositório.

Hospedado via GitHub Pages (branch `main`, pasta raiz).

## painel/

Painel de gestão, em `/painel/`. A página não traz nenhum dado: os números vêm das funções `painel_*` do Supabase, depois da entrada por código enviado ao e-mail.

- O servidor confere em cada pedido a sessão, a lista de e-mails liberados e o nível.
- Sem scripts de terceiros: a biblioteca do Supabase e as fontes ficam nesta pasta.
- Nunca coloque aqui número de loja, nome, e-mail, telefone, senha ou chave secreta.

## loja/

Painel da loja, em `/loja/`. Abre só pelo link pessoal que a pessoa recebe no chat. A página não traz nenhum dado: os números vêm da função `painel-loja` do Supabase, que confere a permissão em cada pedido.

- Sem senha e sem scripts de terceiros. Cada celular assina os próprios pedidos com uma chave que não sai dele.
- Nunca coloque aqui número de loja, nome, e-mail, telefone, senha ou chave secreta.
