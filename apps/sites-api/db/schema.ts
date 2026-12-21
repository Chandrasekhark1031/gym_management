import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core';
export const workspaceRecords = sqliteTable('gym_workspace_records', {
  ownerId: text('owner_id').notNull(), id: text('id').notNull(), kind: text('kind').notNull(),
  payload: text('payload').notNull(), customerPhone: text('customer_phone'), createdAt: text('created_at').notNull(),
}, t => [primaryKey({columns:[t.ownerId,t.id]}),index('idx_workspace_kind').on(t.ownerId,t.kind),uniqueIndex('idx_workspace_phone').on(t.ownerId,t.customerPhone)]);
export const accounts = sqliteTable('gym_login_accounts', {
  id:text('id').primaryKey(),ownerId:text('owner_id').notNull(),customerId:text('customer_id'),role:text('role').notNull(),
  email:text('email').notNull(),passwordHash:text('password_hash').notNull(),createdAt:text('created_at').notNull(),
},t=>[uniqueIndex('idx_account_email_role').on(t.role,t.email),index('idx_account_owner').on(t.ownerId,t.customerId)]);
export const sessions = sqliteTable('gym_login_sessions', {
  tokenHash:text('token_hash').primaryKey(),accountId:text('account_id').notNull().references(()=>accounts.id,{onDelete:'cascade'}),expiresAt:integer('expires_at').notNull(),
},t=>[index('idx_session_account').on(t.accountId)]);
export const authLimits = sqliteTable('gym_auth_limits', {
  key:text('key').primaryKey(),attempts:integer('attempts').notNull(),resetAt:integer('reset_at').notNull(),
});
export const emailEvents = sqliteTable('gym_email_events', {
  ownerId:text('owner_id').notNull(), id:text('id').notNull(), customerId:text('customer_id'),
  recipient:text('recipient').notNull(), type:text('type').notNull(), subject:text('subject').notNull(),
  status:text('status').notNull(), createdAt:text('created_at').notNull(),
  providerId:text('provider_id'), errorCode:text('error_code'),
},t=>[primaryKey({columns:[t.ownerId,t.id]}),index('idx_email_events_history').on(t.ownerId,t.createdAt)]);
export const passwordResetTokens = sqliteTable('gym_password_reset_tokens',{
  accountId:text('account_id').primaryKey().notNull().references(()=>accounts.id,{onDelete:'cascade'}),
  tokenHash:text('token_hash').notNull(),expiresAt:integer('expires_at').notNull(),
  accountEmail:text('account_email').notNull(),passwordHash:text('password_hash').notNull(),
},t=>[uniqueIndex('idx_reset_token_hash').on(t.tokenHash)]);
