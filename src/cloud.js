import {
  CognitoIdentityClient, GetCredentialsForIdentityCommand, GetIdCommand,
} from '@aws-sdk/client-cognito-identity'
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { UserManager, WebStorageStateStore } from 'oidc-client-ts'
import { readBudget } from './budget.js'
import { emptyBudget, SaveConflict, serialize } from './storage.js'

const region = import.meta.env.VITE_AWS_REGION
const provider = `cognito-idp.${region}.amazonaws.com/${import.meta.env.VITE_USER_POOL_ID}`
const issuer = `https://${provider}`
const domain = import.meta.env.VITE_AUTH_DOMAIN
const clientId = import.meta.env.VITE_CLIENT_ID
const identityPoolId = import.meta.env.VITE_IDENTITY_POOL_ID
const bucket = import.meta.env.VITE_DATA_BUCKET
const home = `${window.location.origin}/`

export const auth = new UserManager({
  authority: issuer,
  client_id: clientId,
  redirect_uri: home,
  response_type: 'code',
  scope: 'openid',
  loadUserInfo: false,
  userStore: new WebStorageStateStore({ store: sessionStorage }),
  stateStore: new WebStorageStateStore({ store: sessionStorage }),
})

export async function currentUser() {
  const params = new URLSearchParams(window.location.search)
  if (params.has('state') && (params.has('code') || params.has('error'))) {
    try {
      return await auth.signinRedirectCallback()
    } finally {
      window.history.replaceState(null, '', '/')
    }
  }
  const user = await auth.getUser()
  if (!user || user.expired) return null
  return user
}

export async function signOut() {
  await auth.removeUser()
  const params = new URLSearchParams({ client_id: clientId, logout_uri: home })
  window.location.assign(`${domain}/logout?${params}`)
}

export function cloudStore() {
  const identity = new CognitoIdentityClient({ region })
  let identityId
  let snapshot

  async function logins() {
    const user = await auth.getUser()
    if (!user?.id_token || user.expired) throw new Error('Sessão expirada.')
    return { [provider]: user.id_token }
  }

  const s3 = new S3Client({
    region,
    credentials: async () => {
      const providers = await logins()
      const { Credentials } = await identity.send(new GetCredentialsForIdentityCommand({
        IdentityId: identityId,
        Logins: providers,
      }))
      return {
        accessKeyId: Credentials.AccessKeyId,
        secretAccessKey: Credentials.SecretKey,
        sessionToken: Credentials.SessionToken,
        expiration: Credentials.Expiration,
      }
    },
  })

  return {
    async load() {
      if (!identityId) {
        const result = await identity.send(new GetIdCommand({
          IdentityPoolId: identityPoolId,
          Logins: await logins(),
        }))
        identityId = result.IdentityId
      }
      const key = `budgets/${identityId}/budget.json`
      // List only this user's key: S3 can return 403 for a missing object without a general list grant.
      const { Contents = [] } = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: key }))
      if (!Contents.some((item) => item.Key === key)) {
        snapshot = { key, budget: emptyBudget, etag: null }
      } else {
        const { Body, ETag } = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
        const budget = readBudget(await Body.transformToString())
        if (!ETag) throw new Error('Não foi possível identificar a versão dos dados.')
        snapshot = { key, budget, etag: ETag }
      }
      return snapshot.budget
    },
    async change(update) {
      const { key, budget, etag } = snapshot
      const next = update(budget)
      try {
        const result = await s3.send(new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: serialize(next),
          ContentType: 'application/json',
          CacheControl: 'no-store',
          ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
        }))
        if (!result.ETag) return await this.load()
        snapshot = { key, budget: next, etag: result.ETag }
        return next
      } catch (error) {
        if ([409, 412].includes(error.$metadata?.httpStatusCode)) throw new SaveConflict()
        throw error
      }
    },
  }
}
