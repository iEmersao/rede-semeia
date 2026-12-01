# Rede Semeia

Aplicação web para organizar doadores e doações de uma ONG comunitária. O projeto integra frontend JavaScript com Vite+, API Express e banco MySQL.

## Requisitos

- Node.js 22.18 ou superior e Vite+ 1.x (comando vp).
- MySQL 8.0 ou superior.
- Windows com PowerShell nos comandos de instalação abaixo.

Consulte o guia de instalação do Vite+ em https://www.viteplus.dev/guide/ para instalar o comando global vp.

## Preparar o ambiente local

1. Instale o Vite+ no PowerShell:

   ```powershell
   irm https://vite.plus/ps1 | iex
   ```

   Feche e reabra o terminal e confira:

   ```powershell
   vp --version
   ```

2. Clone o projeto e instale as dependências:

   ```powershell
   git clone https://github.com/iEmersao/rede-semeia.git
   cd rede-semeia
   vp install
   ```

3. Inicie o MySQL e carregue o banco local. No cliente MySQL, a partir da pasta do projeto:

   ```sql
   SOURCE database/schema.sql;
   SOURCE database/seed.sql;
   ```

   **Atenção:** database/schema.sql apaga e recria o banco local rede_semeia. Nunca execute esse arquivo em um banco com dados que deseja preservar.

4. Crie o arquivo local de ambiente:

   ```powershell
   Copy-Item .env.example .env
   ```

5. Configure a conta de administrador. Execute:

   ```powershell
   npm run admin:hash
   ```

   Digite uma senha com pelo menos 12 caracteres no prompt oculto. O comando gera um hash scrypt e um segredo JWT aleatório. Copie os valores exibidos para .env, preencha ADMIN_EMAIL com o e-mail administrativo e ajuste DB_USER e DB_PASSWORD para o seu MySQL.

   Não coloque a senha, ADMIN_PASSWORD_HASH, JWT_SECRET ou o arquivo .env no GitHub. O .env já está no .gitignore.

## Executar em desenvolvimento

Abra dois terminais na pasta do projeto.

Terminal 1 — API:

```powershell
vp run api
```

Terminal 2 — frontend:

```powershell
vp dev
```

Abra http://localhost:5173, entre pela opção **Área administrativa** e use o e-mail e a senha que configurou. Todas as telas e as rotas de dados exigem uma sessão administrativa.

## Funcionalidades

| Rota da interface | Função                                   |
| ----------------- | ---------------------------------------- |
| #/login           | Login administrativo                     |
| #/doadores        | Lista, cadastra, edita e exclui doadores |
| #/doacoes/nova    | Registra uma doação com um ou mais itens |
| #/doacoes         | Consulta doações, doador, data e itens   |

A sessão usa JWT assinado no servidor, armazenado em cookie HttpOnly, SameSite=Strict e com validade de oito horas. A senha não é armazenada em texto claro: o servidor compara um hash scrypt. Após cinco tentativas inválidas do mesmo IP, o login é temporariamente bloqueado.

## API

| Método e rota            | Função                                |
| ------------------------ | ------------------------------------- |
| GET /api/health          | Verifica API e conexão com o banco    |
| POST /api/admin/login    | Inicia sessão administrativa          |
| GET /api/admin/me        | Consulta a sessão atual               |
| POST /api/admin/logout   | Encerra a sessão                      |
| GET /api/doadores        | Lista doadores (autenticado)          |
| POST /api/doadores       | Cadastra doador (autenticado)         |
| PUT /api/doadores/:id    | Atualiza doador (autenticado)         |
| DELETE /api/doadores/:id | Exclui doador (autenticado)           |
| GET /api/itens           | Lista catálogo de itens (autenticado) |
| GET /api/doacoes         | Lista doações (autenticado)           |
| POST /api/doacoes        | Registra doação (autenticado)         |

Exemplos de chamadas da API ficam em api.http. Para operações protegidas, faça login antes e mantenha o cookie de sessão no cliente REST.

## Testes e build

```
npm test
vp check
vp build
```

Em produção, o Express entrega os arquivos compilados de dist/ e escuta na porta fornecida por PORT.

## Publicar no Railway

O repositório inclui railway.json com comando de inicialização e verificação de saúde. Para publicar:

1. Crie um projeto no Railway e conecte este repositório GitHub.
2. Adicione um serviço MySQL ao mesmo projeto.
3. No serviço da aplicação, configure as variáveis abaixo usando as referências do serviço MySQL:

   - NODE_ENV=production
   - DB_HOST = `${{MySQL.MYSQLHOST}}`
   - DB_PORT = `${{MySQL.MYSQLPORT}}`
   - DB_USER = `${{MySQL.MYSQLUSER}}`
   - DB_PASSWORD = `${{MySQL.MYSQLPASSWORD}}`
   - DB_NAME = `${{MySQL.MYSQLDATABASE}}`
   - ADMIN_EMAIL = e-mail que será usado para entrar
   - ADMIN_PASSWORD_HASH e JWT_SECRET = valores gerados localmente com npm run admin:hash

   Configure essas variáveis no painel do Railway, nunca em arquivos versionados.

4. No cliente MySQL remoto, selecione o banco de dados do serviço e execute o conteúdo de database/production.sql. Esse script usa CREATE TABLE IF NOT EXISTS e não apaga tabelas existentes. Não execute database/schema.sql no banco remoto.
5. Faça o deploy e gere um domínio público para o serviço web.
6. Abra https://SEU-DOMINIO/api/health e confirme que API e banco respondem. Depois abra o domínio e teste login, cadastro, edição e registro de doações.

O serviço remoto e o banco precisam estar no mesmo projeto/rede, e o banco deve estar inicializado antes de testar o login. A conta administrativa só existe depois de configurar as variáveis de ambiente. Nenhuma senha padrão é criada pelo código.

## Dados e privacidade

Os registros em database/seed.sql são fictícios para demonstração. Em produção, não carregue dados pessoais reais no repositório. Faça backup do banco antes de qualquer migração.
