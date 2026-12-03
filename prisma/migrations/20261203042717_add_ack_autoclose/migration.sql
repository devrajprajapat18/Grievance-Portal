-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Grievance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "grievanceNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "raisedById" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amountInvolved" DECIMAL,
    "relatedReference" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "currentLevel" INTEGER NOT NULL DEFAULT 1,
    "assignedL1Id" TEXT,
    "assignedL2Id" TEXT,
    "assignedL3Id" TEXT,
    "currentAssigneeId" TEXT,
    "submittedAt" DATETIME NOT NULL,
    "acknowledgedAt" DATETIME,
    "ackDeadline" DATETIME,
    "ackBreached" BOOLEAN NOT NULL DEFAULT false,
    "originalDeadline" DATETIME NOT NULL,
    "currentDeadline" DATETIME NOT NULL,
    "pauseStartedAt" DATETIME,
    "totalPausedWorkingDays" INTEGER NOT NULL DEFAULT 0,
    "resolvedAt" DATETIME,
    "resolutionText" TEXT,
    "autoCloseAt" DATETIME,
    "closedAt" DATETIME,
    "reopenedAt" DATETIME,
    "reopenCount" INTEGER NOT NULL DEFAULT 0,
    "linkedToId" TEXT,
    "breachedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Grievance_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Grievance_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Grievance_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Grievance_assignedL1Id_fkey" FOREIGN KEY ("assignedL1Id") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Grievance_assignedL2Id_fkey" FOREIGN KEY ("assignedL2Id") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Grievance_assignedL3Id_fkey" FOREIGN KEY ("assignedL3Id") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Grievance_currentAssigneeId_fkey" FOREIGN KEY ("currentAssigneeId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Grievance_linkedToId_fkey" FOREIGN KEY ("linkedToId") REFERENCES "Grievance" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Grievance" ("acknowledgedAt", "amountInvolved", "assignedL1Id", "assignedL2Id", "assignedL3Id", "breachedAt", "category", "closedAt", "companyId", "createdAt", "currentAssigneeId", "currentDeadline", "currentLevel", "description", "grievanceNumber", "id", "linkedToId", "originalDeadline", "packageId", "pauseStartedAt", "raisedById", "relatedReference", "reopenCount", "reopenedAt", "resolutionText", "resolvedAt", "status", "subject", "submittedAt", "totalPausedWorkingDays", "updatedAt") SELECT "acknowledgedAt", "amountInvolved", "assignedL1Id", "assignedL2Id", "assignedL3Id", "breachedAt", "category", "closedAt", "companyId", "createdAt", "currentAssigneeId", "currentDeadline", "currentLevel", "description", "grievanceNumber", "id", "linkedToId", "originalDeadline", "packageId", "pauseStartedAt", "raisedById", "relatedReference", "reopenCount", "reopenedAt", "resolutionText", "resolvedAt", "status", "subject", "submittedAt", "totalPausedWorkingDays", "updatedAt" FROM "Grievance";
DROP TABLE "Grievance";
ALTER TABLE "new_Grievance" RENAME TO "Grievance";
CREATE UNIQUE INDEX "Grievance_grievanceNumber_key" ON "Grievance"("grievanceNumber");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
