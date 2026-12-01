# Rede Semeia

Aplicação web para organizar doadores e doações de uma ONG comunitária. O projeto integra frontend JavaScript com Vite+, API Express e banco MySQL.

## Requisitos

- Node.js 22.23.5 ou superior e Vite+ 1.x (comando vp).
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
   if (-not (Test-Path .env)) {
     Copy-Item .env.example .env
   }
   ```

5. Ajuste `DB_USER` e `DB_PASSWORD` no `.env` para as credenciais do seu MySQL local. O `APP_ORIGIN` já libera somente os endereços locais `127.0.0.1:5173` e `localhost:5173` para os formulários protegidos. O `.env.example` já configura a conta de demonstração do trabalho:

   | Campo  | Valor                    |
   | ------ | ------------------------ |
   | E-mail | `voluntario@exemplo.com` |
   | Senha  | `conectadoa123`          |

   A conta usa hash scrypt e um segredo de demonstração para desenvolvimento local. Não reutilize essas credenciais em qualquer ambiente público. Para criar outra conta/senha, execute `npm run admin:hash` e substitua `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` e `JWT_SECRET` no `.env`.

   O arquivo `.env` é ignorado pelo Git. Nunca envie credenciais reais ao GitHub.

## Executar em desenvolvimento

Com o MySQL iniciado e o arquivo .env configurado, abra um terminal na pasta do projeto e execute:

```powershell
npm run dev:all
```

Esse comando inicia a API e a interface ao mesmo tempo. Mantenha o terminal aberto e acesse http://127.0.0.1:5173. Para encerrar os dois processos, pressione Ctrl+C.

A API responde em http://127.0.0.1:3000/api/health. O indicador no topo da interface deve mostrar API e banco como ok. Se o banco aparecer sem conexão, confira se o serviço MySQL está ativo e se DB_USER, DB_PASSWORD e DB_NAME no .env estão corretos.

Também é possível iniciar os processos separadamente em dois terminais: vp run api para a API e vp dev para a interface.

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

## Dados e privacidade

Os registros em database/seed.sql são fictícios para demonstração. Em produção, não carregue dados pessoais reais no repositório. Faça backup do banco antes de qualquer migração.
