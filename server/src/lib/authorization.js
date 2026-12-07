import { ApiError } from './ApiError.js'

export function assertOwnership(user, ownerId, message = 'You do not have access to this resource.') {
  if (!user || !ownerId) throw ApiError.forbidden(message)
  if (String(user.id) !== String(ownerId)) throw ApiError.forbidden(message)
}

export function isAdmin(user) {
  return user?.role === 'admin'
}

export function isStudent(user) {
  return user?.role === 'student'
}
