-- Rollback for 0017_row_level_security.sql
DROP POLICY IF EXISTS "DataKey_owner" ON "DataKey"
--> statement-breakpoint
ALTER TABLE "DataKey" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "DataKey" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMemberPermission_team" ON "TeamMemberPermission"
--> statement-breakpoint
ALTER TABLE "TeamMemberPermission" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "TeamMemberPermission" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamInvitation_party" ON "TeamInvitation"
--> statement-breakpoint
ALTER TABLE "TeamInvitation" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "TeamInvitation" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_delete" ON "TeamMember"
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_update" ON "TeamMember"
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_insert" ON "TeamMember"
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_read" ON "TeamMember"
--> statement-breakpoint
ALTER TABLE "TeamMember" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "TeamMember" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_member_delete" ON "Team"
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_member_update" ON "Team"
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_insert" ON "Team"
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_read" ON "Team"
--> statement-breakpoint
ALTER TABLE "Team" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Team" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_owner_delete" ON "FoodItem"
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_owner_update" ON "FoodItem"
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_owner_insert" ON "FoodItem"
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_read" ON "FoodItem"
--> statement-breakpoint
ALTER TABLE "FoodItem" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FoodItem" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ChatMessage_parent" ON "ChatMessage"
--> statement-breakpoint
ALTER TABLE "ChatMessage" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ChatMessage" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "StoryTask_parent" ON "StoryTask"
--> statement-breakpoint
ALTER TABLE "StoryTask" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "StoryTask" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Task_parent" ON "Task"
--> statement-breakpoint
ALTER TABLE "Task" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Task" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Column_parent" ON "Column"
--> statement-breakpoint
ALTER TABLE "Column" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Column" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Project_space" ON "Project"
--> statement-breakpoint
ALTER TABLE "Project" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Project" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Section_space" ON "Section"
--> statement-breakpoint
ALTER TABLE "Section" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Section" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Tag_space" ON "Tag"
--> statement-breakpoint
ALTER TABLE "Tag" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Tag" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_insert" ON "Notification"
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_owner_delete" ON "Notification"
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_owner_update" ON "Notification"
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_owner_read" ON "Notification"
--> statement-breakpoint
ALTER TABLE "Notification" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Notification" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceCategoryMapping_owner" ON "FinanceCategoryMapping"
--> statement-breakpoint
ALTER TABLE "FinanceCategoryMapping" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceCategoryMapping" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceBudget_owner" ON "FinanceBudget"
--> statement-breakpoint
ALTER TABLE "FinanceBudget" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceBudget" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceRecurringOccurrence_owner" ON "FinanceRecurringOccurrence"
--> statement-breakpoint
ALTER TABLE "FinanceRecurringOccurrence" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceRecurringOccurrence" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceTransaction_owner" ON "FinanceTransaction"
--> statement-breakpoint
ALTER TABLE "FinanceTransaction" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceTransaction" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceRecurringRule_owner" ON "FinanceRecurringRule"
--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceImportBatch_owner" ON "FinanceImportBatch"
--> statement-breakpoint
ALTER TABLE "FinanceImportBatch" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceImportBatch" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceCategory_owner" ON "FinanceCategory"
--> statement-breakpoint
ALTER TABLE "FinanceCategory" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceCategory" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceSettings_owner" ON "FinanceSettings"
--> statement-breakpoint
ALTER TABLE "FinanceSettings" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceSettings" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceAccount_owner" ON "FinanceAccount"
--> statement-breakpoint
ALTER TABLE "FinanceAccount" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceAccount" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "BodyMetric_owner" ON "BodyMetric"
--> statement-breakpoint
ALTER TABLE "BodyMetric" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "BodyMetric" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ActivityLog_owner" ON "ActivityLog"
--> statement-breakpoint
ALTER TABLE "ActivityLog" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ActivityLog" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "WaterLog_owner" ON "WaterLog"
--> statement-breakpoint
ALTER TABLE "WaterLog" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "WaterLog" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodEntry_owner" ON "FoodEntry"
--> statement-breakpoint
ALTER TABLE "FoodEntry" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FoodEntry" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "MealLog_owner" ON "MealLog"
--> statement-breakpoint
ALTER TABLE "MealLog" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "MealLog" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodImportBatch_owner" ON "FoodImportBatch"
--> statement-breakpoint
ALTER TABLE "FoodImportBatch" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FoodImportBatch" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "HealthProfile_owner" ON "HealthProfile"
--> statement-breakpoint
ALTER TABLE "HealthProfile" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "HealthProfile" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Conversation_owner" ON "Conversation"
--> statement-breakpoint
ALTER TABLE "Conversation" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Conversation" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "UserPreference_owner" ON "UserPreference"
--> statement-breakpoint
ALTER TABLE "UserPreference" DISABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "UserPreference" NO FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP FUNCTION IF EXISTS app_has_invitation(text)
--> statement-breakpoint
DROP FUNCTION IF EXISTS app_is_team_member(text)
--> statement-breakpoint
DROP FUNCTION IF EXISTS app_uid()
