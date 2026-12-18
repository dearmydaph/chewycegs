# Chewy CEGs — implantação
- Interface: index.html, portal.js e assets (layout original otimizado).
- Backend: função chewy-portal com JWT obrigatório, tabela chewy_portal_state com RLS e acesso exclusivo do serviço.
- Entre com o e-mail da conta admin existente. Joiners usam @ e senha provisória criada no painel.
- Pagamentos: referência do Pix realizado fora do site, conferência/baixa manual; não existe integração automática com o Inter.
- Ative GitHub Pages em Settings > Pages > Deploy from a branch > main > / (root).
- Antes de operar, valide o login com uma conta de teste, confira as regras e faça um teste de ponta a ponta de reserva, pagamento e envio.
- A versão usa um documento JSON versionado para persistir o painel; as tabelas anteriores não foram substituídas.
