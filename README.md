# Plutus

[![Status do deploy em produção (`main`)](https://github.com/Rafaellinos/plutus/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/Rafaellinos/plutus/actions/workflows/deploy.yml)

O nome vem de Plutus (em grego, Πλοῦτος, "riqueza"), deus grego da riqueza e da abundância. Filho de Deméter, deusa da colheita, ele era retratado como uma criança com a cornucópia nos braços. Segundo a lenda, Zeus o cegou para que distribuísse a riqueza sem olhar a quem.

Planejador financeiro pessoal mensal, em português, com valores em reais. O painel funciona no celular e no computador.

- Cadastre entradas e gastos avulsos. Para salário, selecione **Ganho fixo mensal**. Para gastos recorrentes, selecione **Mensal por prazo indeterminado**.
- Para parcelar, informe o valor total ou o valor de cada parcela, a parcela atual e o total de parcelas. Por exemplo, para a parcela 6/12 com data de 15/11/2026, o app lança as parcelas 1 a 5 de junho a outubro. Ao informar o valor total, os centavos restantes vão para as primeiras parcelas, para que a soma bata com o total.
- Nos gastos, informe a forma de pagamento (cartão de crédito, débito ou Pix). Os totais de cada uma aparecem na visão geral.
- Lançamentos mensais entram em todos os meses a partir da data inicial, inclusive em meses passados. Para um salário cadastrado no meio do ano, use **Começar em janeiro**.
- As datas usam o formato DD/MM/AAAA. Digite apenas os números ou use o botão de calendário.
- Ao editar ou excluir um lançamento recorrente ou parcelado, a mudança vale para toda a série. Para encerrar um lançamento mensal mantendo o histórico, informe o último mês ao editar.
- Alterne entre os totais mensais e anuais. Os gráficos incluem os lançamentos projetados para meses futuros.
- Atualize o **Cofrinho** com o valor que tem guardado hoje. Ele é independente do saldo do orçamento.
- Digite apenas números nos campos de valor: `15990` vira `159,90`.

## Rodar localmente

Requer Node.js 22.12 ou superior.

```bash
npm ci
npm run dev
```

Use o endereço mostrado pelo Vite. No modo local, os dados ficam no navegador para aquele endereço. Eles não são enviados ao GitHub nem migrados automaticamente para a AWS.

## Publicar na AWS

A infraestrutura fica em `infra/`, em Terraform. Ela usa CloudFront com OAC e um bucket S3 privado para os arquivos do site. O login é uma página do próprio app, com e-mail e senha validados por um User Pool do Cognito (plano Essentials). Não há cadastro: só entra quem o administrador criar no console ou pela CLI. Depois do login, o Cognito emite credenciais temporárias que acessam somente o registro da própria pessoa em outro bucket S3, privado e versionado.

### Estado do Terraform e esteira

O estado fica no bucket S3 indicado em `infra/backend.hcl`, com versionamento e trava nativa do S3 (`use_lockfile`). O mesmo arquivo é usado no seu computador e no GitHub Actions. O bucket e o papel IAM da esteira são criados uma única vez por `infra/bootstrap/`, cujo próprio estado também fica nesse bucket (chave `bootstrap/`). Para alterar o bootstrap:

```bash
terraform -chdir=infra/bootstrap init -backend-config=../backend.hcl
terraform -chdir=infra/bootstrap apply
```

O workflow `.github/workflows/deploy.yml` roda a cada push na `main`, ou manualmente. Ele aplica o Terraform e publica o site. O GitHub assume o papel `plutus-github-deploy` via OIDC, sem chaves guardadas. Só a branch `main` deste repositório pode assumi-lo, e o papel não lê nem apaga os registros financeiros. Antes do primeiro uso, guarde o ARN mostrado na saída `deploy_role_arn` do bootstrap como *secret* do repositório. Como o repositório é público, os logs da esteira também são: um secret é ocultado nos logs, uma variável não.

```bash
terraform -chdir=infra/bootstrap output -raw deploy_role_arn | gh secret set AWS_DEPLOY_ROLE_ARN
aws iam get-role --role-name plutus-github-deploy --query Role.RoleId --output text | gh secret set AWS_DEPLOY_ROLE_ID
```

O segundo secret é o ID único do papel (`AROA…`). A esteira o oculta no log porque o ID da conta pode ser decodificado dele. Se o papel for recriado, atualize esse secret.

### Domínio (DNS na Cloudflare)

O site responde em `https://plutus.veloso-lino.dev` (variável `domain` em `infra/variables.tf`). O CloudFront usa um certificado do ACM. Os registros DNS são criados à mão na Cloudflare, com o proxy desligado (nuvem cinza):

| Tipo | Nome | Destino |
| --- | --- | --- |
| CNAME | `plutus` | saída `cloudfront_domain` |
| CNAME | nome em `certificate_validation` | valor em `certificate_validation` |

```bash
terraform -chdir=infra output cloudfront_domain
terraform -chdir=infra output certificate_validation
```

Na primeira configuração, crie o certificado com `terraform -chdir=infra apply -target=aws_acm_certificate.site` e adicione os registros. Depois rode o `apply` completo, que aguarda a emissão do certificado e liga o domínio ao CloudFront. Mantenha o registro de validação: o ACM o usa para renovar o certificado automaticamente.

### Publicar pelo computador

1. Com credenciais da AWS configuradas, crie ou atualize os recursos (região padrão: `us-east-1`):

   ```bash
   terraform -chdir=infra init -backend-config=backend.hcl
   terraform -chdir=infra apply
   ```

2. Com as dependências instaladas, gere e publique o site. O script lê os identificadores públicos nas saídas do Terraform e envia o HTML depois dos arquivos estáticos.

   ```bash
   bash infra/publish.sh
   ```

3. Crie cada usuário no User Pool. O ID aparece em `terraform -chdir=infra output user_pool_id`. No console, use o e-mail como nome de usuário, marque o e-mail como verificado e defina uma senha temporária: no primeiro acesso, o app pede uma senha nova. Pela CLI, para já definir a senha definitiva:

   ```bash
   aws cognito-idp admin-create-user --region us-east-1 --user-pool-id "$USER_POOL_ID" \
     --username pessoa@exemplo.com --message-action SUPPRESS \
     --user-attributes Name=email,Value=pessoa@exemplo.com Name=email_verified,Value=true
   aws cognito-idp admin-set-user-password --region us-east-1 --user-pool-id "$USER_POOL_ID" \
     --username pessoa@exemplo.com --password "$SENHA" --permanent
   ```

   Para bloquear alguém, desative o usuário (`admin-disable-user`). As senhas precisam de 12 caracteres, com maiúscula, minúscula, número e símbolo. A sessão dura até 1 dia e termina ao fechar a aba.

Use **Atualizar lançamentos** para carregar mudanças feitas em outro aparelho. Se dois aparelhos tentarem salvar versões diferentes, o app recarrega o orçamento e avisa sobre o conflito.

## Formato dos dados

Cada pessoa tem um único registro JSON, identificado pelo `sub` do usuário no Cognito (`ownerId`):

```json
{
  "schema": "plutus/budget",
  "version": 3,
  "ownerId": "b4f8…-sub-do-cognito",
  "revision": 12,
  "updatedAt": "2026-12-10T12:00:00.000Z",
  "savingsCents": 150000,
  "entries": [
    { "id": "…", "type": "income", "name": "Salário", "cents": 500000, "date": "2026-12-05", "schedule": "monthly" }
  ]
}
```

O registro só usa texto, inteiros em centavos e datas ISO, então pode ser guardado sem conversão em diferentes armazenamentos:

- **S3** (atual): objeto `budgets/<ownerId>.json`. A gravação usa o ETag como condição.
- **DynamoDB**: um item por pessoa com chave de partição `ownerId`, gravado com `ConditionExpression: revision = :anterior`. O limite de 400 KB por item comporta milhares de lançamentos.
- **Navegador** (modo local): chave `saldo-claro/budget-v1` no `localStorage`.

Para trocar de armazenamento, implemente um adaptador com `read(ownerId)` e `write(ownerId, record, token)` e passe-o para `recordStore` em `src/storage.js`, como faz `s3Adapter` em `src/cloud.js`. O app continua lendo os formatos locais antigos (versões 1 e 2) e grava a versão 3 no próximo salvamento.

Os custos dependem do armazenamento, das requisições e da entrega do site. Consulte [S3](https://aws.amazon.com/s3/pricing/), [CloudFront](https://aws.amazon.com/cloudfront/pricing/) e [Cognito](https://aws.amazon.com/cognito/pricing/). Versões antigas dos dados são retidas para recuperação.
