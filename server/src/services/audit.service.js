import { AuditLog } from '../models/AuditLog.js'

export async function recordAudit({
  institute,
  actor,
  action,
  entityType,
  entityId,
  reason = '',
  metadata = {},
  requestId = '',
}) {
  return AuditLog.create({
    institute,
    actor,
    action,
    entityType,
    entityId,
    reason,
    metadata,
    requestId,
  })
}

export async function listAuditLogs({ institute, entityType, entityId, action, limit = 50 }) {
  const filter = { institute }
  if (entityType) filter.entityType = entityType
  if (entityId) filter.entityId = entityId
  if (action) filter.action = action
  const docs = await AuditLog.find(filter)
    .populate('actor', 'name email role')
    .sort({ createdAt: -1 })
    .limit(Math.min(200, Math.max(1, limit)))
    .lean()
  return docs.map((doc) => ({
    id: doc._id.toString(),
    action: doc.action,
    entityType: doc.entityType,
    entityId: doc.entityId.toString(),
    reason: doc.reason,
    metadata: doc.metadata,
    actor: doc.actor
      ? { id: doc.actor._id.toString(), name: doc.actor.name, email: doc.actor.email, role: doc.actor.role }
      : null,
    requestId: doc.requestId,
    createdAt: doc.createdAt,
  }))
}
