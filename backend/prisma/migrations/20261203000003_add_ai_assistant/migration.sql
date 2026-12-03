-- Migration: Add AI Assistant Conversations, Messages, and Actions

CREATE TYPE "AssistantRole" AS ENUM ('USER', 'ASSISTANT', 'TOOL');
CREATE TYPE "AssistantInputMode" AS ENUM ('TEXT', 'VOICE');
CREATE TYPE "AssistantRiskLevel" AS ENUM ('READ', 'WRITE_LOW', 'WRITE_HIGH');
CREATE TYPE "AssistantActionStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'EXECUTED', 'REJECTED', 'FAILED');

CREATE TABLE "AssistantConversation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New Conversation',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssistantConversation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistantMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "AssistantRole" NOT NULL,
    "inputMode" "AssistantInputMode" NOT NULL DEFAULT 'TEXT',
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssistantMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistantAction" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "riskLevel" "AssistantRiskLevel" NOT NULL,
    "status" "AssistantActionStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "arguments" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "result" JSONB,
    "errorMessage" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "executedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssistantAction_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AssistantConversation_userId_updatedAt_idx" ON "AssistantConversation"("userId", "updatedAt");
CREATE INDEX "AssistantMessage_conversationId_createdAt_idx" ON "AssistantMessage"("conversationId", "createdAt");
CREATE INDEX "AssistantMessage_userId_idx" ON "AssistantMessage"("userId");
CREATE UNIQUE INDEX "AssistantAction_userId_idempotencyKey_key" ON "AssistantAction"("userId", "idempotencyKey");
CREATE INDEX "AssistantAction_conversationId_createdAt_idx" ON "AssistantAction"("conversationId", "createdAt");
CREATE INDEX "AssistantAction_userId_status_idx" ON "AssistantAction"("userId", "status");

ALTER TABLE "AssistantConversation" ADD CONSTRAINT "AssistantConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistantMessage" ADD CONSTRAINT "AssistantMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AssistantConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistantMessage" ADD CONSTRAINT "AssistantMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistantAction" ADD CONSTRAINT "AssistantAction_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AssistantConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistantAction" ADD CONSTRAINT "AssistantAction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
