# Saldo Claro

Planejador financeiro pessoal mensal, em português, com valores em reais. O painel funciona no celular e no computador.

- Cadastre, edite e exclua entradas, gastos fixos e gastos variáveis.
- Navegue por mês e veja entradas, saídas, saldo e composição dos gastos.
- Cada lançamento pertence ao mês da sua data. Gastos fixos são uma categoria e não se repetem automaticamente.

## Rodar localmente

Requer Node.js 22.12 ou superior.

```bash
npm ci
npm run dev
```

Use o endereço mostrado pelo Vite. No modo local, os dados ficam no navegador para aquele endereço. Eles não são enviados ao GitHub nem migrados automaticamente para a AWS.

## Publicar na AWS após aprovação

A stack em `infra/stack.yaml` usa CloudFront com OAC e um bucket S3 privado para os arquivos do site. O Cognito faz o login e emite credenciais temporárias, que permitem acessar somente o arquivo de orçamento da conta em outro bucket S3, privado e versionado. A página de login pode ser acessada pelo endereço público, mas o cadastro é restrito ao administrador.

1. Escolha uma região comercial da AWS e um prefixo disponível para o domínio do Cognito. Crie a stack:

   ```bash
   aws cloudformation deploy --region "$REGIAO" \
     --stack-name saldo-claro --template-file infra/stack.yaml \
     --capabilities CAPABILITY_IAM \
     --parameter-overrides AuthDomainPrefix="$PREFIXO_COGNITO"
   ```

2. Com as dependências instaladas, gere e publique o site. O script lê os identificadores públicos dos recursos da stack e envia o HTML depois dos arquivos estáticos.

   ```bash
   bash infra/publish.sh saldo-claro "$REGIAO"
   ```

3. No User Pool cujo ID aparece na saída `UserPoolId`, crie sua conta pessoal. Use o e-mail como usuário e atributo de e-mail. Para receber o convite padrão do Cognito, escolha envio por e-mail e defina uma senha temporária. Acesse a `SiteUrl` e troque a senha no primeiro login.

Depois do login, os dados são salvos diretamente no S3. Use **Atualizar lançamentos** para carregar mudanças feitas em outro aparelho. Se dois aparelhos tentarem salvar versões diferentes, o app recarrega o orçamento e avisa sobre o conflito.

Os custos dependem do armazenamento, das requisições e da entrega do site. Consulte [S3](https://aws.amazon.com/s3/pricing/), [CloudFront](https://aws.amazon.com/cloudfront/pricing/) e [Cognito](https://aws.amazon.com/cognito/pricing/). Versões antigas dos dados são retidas para recuperação.
