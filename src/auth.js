import {
  CognitoIdentityProviderClient, InitiateAuthCommand, RespondToAuthChallengeCommand, RevokeTokenCommand,
} from '@aws-sdk/client-cognito-identity-provider'

export const region = import.meta.env.VITE_AWS_REGION
export const userPoolId = import.meta.env.VITE_USER_POOL_ID
const clientId = import.meta.env.VITE_CLIENT_ID
const sessionKey = 'plutus/session'
const idp = new CognitoIdentityProviderClient({ region })
const endListeners = new Set()

export class SessionExpired extends Error {}

function claims(token) {
  const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

function saveSession(result, previous) {
  const session = {
    idToken: result.IdToken,
    refreshToken: result.RefreshToken ?? previous?.refreshToken,
    expiresAt: Date.now() + result.ExpiresIn * 1000,
  }
  sessionStorage.setItem(sessionKey, JSON.stringify(session))
  return session
}

function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(sessionKey))
  } catch {
    return null
  }
}

function endSession() {
  sessionStorage.removeItem(sessionKey)
  for (const listener of endListeners) listener()
}

export function onSessionEnd(listener) {
  endListeners.add(listener)
  return () => endListeners.delete(listener)
}

/** The signed-in person ({ ownerId, email }), or null. */
export function currentUser() {
  const session = readSession()
  if (!session?.idToken || !session.refreshToken) return null
  const { sub, email } = claims(session.idToken)
  return { ownerId: sub, email }
}

/** A valid ID token, refreshed with the refresh token when it is about to expire. */
export async function idToken() {
  const session = readSession()
  if (!session?.refreshToken) throw new SessionExpired()
  if (session.expiresAt - Date.now() > 60_000) return session.idToken
  try {
    const { AuthenticationResult } = await idp.send(new InitiateAuthCommand({
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: clientId,
      AuthParameters: { REFRESH_TOKEN: session.refreshToken },
    }))
    return saveSession(AuthenticationResult, session).idToken
  } catch (error) {
    if (error.name === 'NotAuthorizedException') {
      endSession()
      throw new SessionExpired()
    }
    throw error
  }
}

function finish(response) {
  if (response.AuthenticationResult) {
    saveSession(response.AuthenticationResult)
    return { done: true }
  }
  if (response.ChallengeName === 'NEW_PASSWORD_REQUIRED') {
    return { done: false, session: response.Session, username: response.ChallengeParameters.USER_ID_FOR_SRP }
  }
  // Other challenges (MFA, for example) are not enabled in this user pool.
  throw Object.assign(new Error('Unsupported challenge'), { name: 'UnsupportedChallenge' })
}

/** Signs in with e-mail and password. Returns { done: false, ... } when a new password is required. */
export async function signIn(email, password) {
  return finish(await idp.send(new InitiateAuthCommand({
    AuthFlow: 'USER_PASSWORD_AUTH',
    ClientId: clientId,
    AuthParameters: { USERNAME: email, PASSWORD: password },
  })))
}

/** Answers the first-login challenge of an account created with a temporary password. */
export async function setNewPassword(challenge, password) {
  return finish(await idp.send(new RespondToAuthChallengeCommand({
    ChallengeName: 'NEW_PASSWORD_REQUIRED',
    ClientId: clientId,
    Session: challenge.session,
    ChallengeResponses: { USERNAME: challenge.username, NEW_PASSWORD: password },
  })))
}

export async function signOut() {
  const session = readSession()
  endSession()
  if (session?.refreshToken) {
    await idp.send(new RevokeTokenCommand({ ClientId: clientId, Token: session.refreshToken })).catch(() => {})
  }
}

export function authErrorMessage(error) {
  switch (error?.name) {
    case 'NotAuthorizedException':
    case 'UserNotFoundException':
      if (/temporary password/i.test(error.message)) return 'A senha temporária expirou. Peça uma nova ao administrador.'
      if (/disabled/i.test(error.message)) return 'Esta conta está desativada. Fale com o administrador.'
      if (/session/i.test(error.message)) return 'O tempo para trocar a senha acabou. Entre novamente.'
      return 'E-mail ou senha incorretos.'
    case 'InvalidPasswordException':
      return 'A nova senha precisa ter ao menos 12 caracteres, com letra maiúscula, minúscula, número e símbolo.'
    case 'PasswordResetRequiredException':
      return 'Sua senha precisa ser redefinida. Fale com o administrador.'
    case 'UserNotConfirmedException':
      return 'Esta conta ainda não foi liberada. Fale com o administrador.'
    case 'TooManyRequestsException':
    case 'LimitExceededException':
    case 'TooManyFailedAttemptsException':
      return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
    case 'UnsupportedChallenge':
      return 'Esta conta exige uma etapa de login que o app não oferece. Fale com o administrador.'
    default:
      return 'Não foi possível entrar. Verifique a conexão e tente novamente.'
  }
}
