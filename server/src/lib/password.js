import bcrypt from 'bcryptjs'

const ROUNDS = 12
const DUMMY_HASH = bcrypt.hashSync('invalid-password-placeholder', ROUNDS)

export async function hashPassword(password) {
  return bcrypt.hash(password, ROUNDS)
}

export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash || DUMMY_HASH)
}

export async function dummyPasswordCheck(password) {
  await bcrypt.compare(password, DUMMY_HASH)
}
