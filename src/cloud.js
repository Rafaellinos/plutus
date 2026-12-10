import {
  CognitoIdentityClient, GetCredentialsForIdentityCommand, GetIdCommand,
} from '@aws-sdk/client-cognito-identity'
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { idToken, region, userPoolId } from './auth.js'
import { recordStore, SaveConflict } from './storage.js'

const provider = `cognito-idp.${region}.amazonaws.com/${userPoolId}`
const identityPoolId = import.meta.env.VITE_IDENTITY_POOL_ID
const bucket = import.meta.env.VITE_DATA_BUCKET

// Temporary AWS credentials from the identity pool. The role only reaches the signed-in person's record.
function credentials() {
  const identity = new CognitoIdentityClient({ region })
  let identityId
  return async () => {
    const logins = { [provider]: await idToken() }
    identityId ??= (await identity.send(new GetIdCommand({ IdentityPoolId: identityPoolId, Logins: logins }))).IdentityId
    const { Credentials } = await identity.send(new GetCredentialsForIdentityCommand({
      IdentityId: identityId,
      Logins: logins,
    }))
    return {
      accessKeyId: Credentials.AccessKeyId,
      secretAccessKey: Credentials.SecretKey,
      sessionToken: Credentials.SessionToken,
      expiration: Credentials.Expiration,
    }
  }
}

// One object per person: budgets/<ownerId>.json, written only if its ETag did not change.
export function s3Adapter(s3) {
  const keyOf = (ownerId) => `budgets/${ownerId}.json`
  return {
    async read(ownerId) {
      const key = keyOf(ownerId)
      // List only this person's key: S3 can return 403 for a missing object without a list grant.
      const { Contents = [] } = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: key }))
      if (!Contents.some((item) => item.Key === key)) return null
      const { Body, ETag } = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
      if (!ETag) throw new Error('Não foi possível identificar a versão dos dados.')
      return { record: JSON.parse(await Body.transformToString()), token: ETag }
    },
    async write(ownerId, record, token) {
      try {
        await s3.send(new PutObjectCommand({
          Bucket: bucket,
          Key: keyOf(ownerId),
          Body: JSON.stringify(record),
          ContentType: 'application/json',
          CacheControl: 'no-store',
          ...(token ? { IfMatch: token } : { IfNoneMatch: '*' }),
        }))
      } catch (error) {
        if ([409, 412].includes(error.$metadata?.httpStatusCode)) throw new SaveConflict()
        throw error
      }
    },
  }
}

export function cloudStore(user) {
  const s3 = new S3Client({ region, credentials: credentials() })
  return recordStore(s3Adapter(s3), user.ownerId)
}
