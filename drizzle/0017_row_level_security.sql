-- AND-ACL-03: row-level security. Every statement from the app role carries
-- app.user_id (set by lib/db/index.ts); these policies read it through app_uid().
-- better-auth's tables (user, session, account, verification) are not covered:
-- they are reached only over the admin connection.
CREATE OR REPLACE FUNCTION app_uid() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_is_team_member(team text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM "TeamMember" WHERE "teamId" = team AND "userId" = app_uid())
$$
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_has_invitation(team text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM "TeamInvitation" WHERE "teamId" = team AND "inviteeId" = app_uid())
$$
--> statement-breakpoint
ALTER TABLE "UserPreference" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "UserPreference" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "UserPreference_owner" ON "UserPreference"
--> statement-breakpoint
CREATE POLICY "UserPreference_owner" ON "UserPreference" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "Conversation" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Conversation" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Conversation_owner" ON "Conversation"
--> statement-breakpoint
CREATE POLICY "Conversation_owner" ON "Conversation" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "HealthProfile" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "HealthProfile" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "HealthProfile_owner" ON "HealthProfile"
--> statement-breakpoint
CREATE POLICY "HealthProfile_owner" ON "HealthProfile" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FoodImportBatch" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FoodImportBatch" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodImportBatch_owner" ON "FoodImportBatch"
--> statement-breakpoint
CREATE POLICY "FoodImportBatch_owner" ON "FoodImportBatch" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "MealLog" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "MealLog" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "MealLog_owner" ON "MealLog"
--> statement-breakpoint
CREATE POLICY "MealLog_owner" ON "MealLog" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FoodEntry" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FoodEntry" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodEntry_owner" ON "FoodEntry"
--> statement-breakpoint
CREATE POLICY "FoodEntry_owner" ON "FoodEntry" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "WaterLog" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "WaterLog" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "WaterLog_owner" ON "WaterLog"
--> statement-breakpoint
CREATE POLICY "WaterLog_owner" ON "WaterLog" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "ActivityLog" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ActivityLog" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ActivityLog_owner" ON "ActivityLog"
--> statement-breakpoint
CREATE POLICY "ActivityLog_owner" ON "ActivityLog" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "BodyMetric" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "BodyMetric" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "BodyMetric_owner" ON "BodyMetric"
--> statement-breakpoint
CREATE POLICY "BodyMetric_owner" ON "BodyMetric" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceAccount" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceAccount" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceAccount_owner" ON "FinanceAccount"
--> statement-breakpoint
CREATE POLICY "FinanceAccount_owner" ON "FinanceAccount" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceSettings" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceSettings" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceSettings_owner" ON "FinanceSettings"
--> statement-breakpoint
CREATE POLICY "FinanceSettings_owner" ON "FinanceSettings" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceCategory" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceCategory" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceCategory_owner" ON "FinanceCategory"
--> statement-breakpoint
CREATE POLICY "FinanceCategory_owner" ON "FinanceCategory" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceImportBatch" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceImportBatch" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceImportBatch_owner" ON "FinanceImportBatch"
--> statement-breakpoint
CREATE POLICY "FinanceImportBatch_owner" ON "FinanceImportBatch" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceRecurringRule_owner" ON "FinanceRecurringRule"
--> statement-breakpoint
CREATE POLICY "FinanceRecurringRule_owner" ON "FinanceRecurringRule" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceTransaction" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceTransaction_owner" ON "FinanceTransaction"
--> statement-breakpoint
CREATE POLICY "FinanceTransaction_owner" ON "FinanceTransaction" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceRecurringOccurrence" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceRecurringOccurrence" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceRecurringOccurrence_owner" ON "FinanceRecurringOccurrence"
--> statement-breakpoint
CREATE POLICY "FinanceRecurringOccurrence_owner" ON "FinanceRecurringOccurrence" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceBudget" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceBudget" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceBudget_owner" ON "FinanceBudget"
--> statement-breakpoint
CREATE POLICY "FinanceBudget_owner" ON "FinanceBudget" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "FinanceCategoryMapping" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FinanceCategoryMapping" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FinanceCategoryMapping_owner" ON "FinanceCategoryMapping"
--> statement-breakpoint
CREATE POLICY "FinanceCategoryMapping_owner" ON "FinanceCategoryMapping" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Notification" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_owner_read" ON "Notification"
--> statement-breakpoint
CREATE POLICY "Notification_owner_read" ON "Notification" FOR SELECT USING ("userId" = app_uid())
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_owner_update" ON "Notification"
--> statement-breakpoint
CREATE POLICY "Notification_owner_update" ON "Notification" FOR UPDATE USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_owner_delete" ON "Notification"
--> statement-breakpoint
CREATE POLICY "Notification_owner_delete" ON "Notification" FOR DELETE USING ("userId" = app_uid())
--> statement-breakpoint
DROP POLICY IF EXISTS "Notification_insert" ON "Notification"
--> statement-breakpoint
CREATE POLICY "Notification_insert" ON "Notification" FOR INSERT WITH CHECK (app_uid() IS NOT NULL)
--> statement-breakpoint
ALTER TABLE "Tag" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Tag" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Tag_space" ON "Tag"
--> statement-breakpoint
CREATE POLICY "Tag_space" ON "Tag" FOR ALL USING ("userId" = app_uid() OR ("teamId" IS NOT NULL AND app_is_team_member("teamId"))) WITH CHECK ("userId" = app_uid() OR ("teamId" IS NOT NULL AND app_is_team_member("teamId")))
--> statement-breakpoint
ALTER TABLE "Section" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Section" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Section_space" ON "Section"
--> statement-breakpoint
CREATE POLICY "Section_space" ON "Section" FOR ALL USING ("userId" = app_uid() OR ("teamId" IS NOT NULL AND app_is_team_member("teamId"))) WITH CHECK ("userId" = app_uid() OR ("teamId" IS NOT NULL AND app_is_team_member("teamId")))
--> statement-breakpoint
ALTER TABLE "Project" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Project" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Project_space" ON "Project"
--> statement-breakpoint
CREATE POLICY "Project_space" ON "Project" FOR ALL USING ("userId" = app_uid() OR ("teamId" IS NOT NULL AND app_is_team_member("teamId"))) WITH CHECK ("userId" = app_uid() OR ("teamId" IS NOT NULL AND app_is_team_member("teamId")))
--> statement-breakpoint
ALTER TABLE "Column" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Column" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Column_parent" ON "Column"
--> statement-breakpoint
CREATE POLICY "Column_parent" ON "Column" FOR ALL USING (EXISTS (SELECT 1 FROM "Project" p WHERE p."id" = "Column"."projectId")) WITH CHECK (EXISTS (SELECT 1 FROM "Project" p WHERE p."id" = "Column"."projectId"))
--> statement-breakpoint
ALTER TABLE "Task" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Task" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Task_parent" ON "Task"
--> statement-breakpoint
CREATE POLICY "Task_parent" ON "Task" FOR ALL USING (EXISTS (SELECT 1 FROM "Project" p WHERE p."id" = "Task"."projectId")) WITH CHECK (EXISTS (SELECT 1 FROM "Project" p WHERE p."id" = "Task"."projectId"))
--> statement-breakpoint
ALTER TABLE "StoryTask" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "StoryTask" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "StoryTask_parent" ON "StoryTask"
--> statement-breakpoint
CREATE POLICY "StoryTask_parent" ON "StoryTask" FOR ALL USING (EXISTS (SELECT 1 FROM "Task" p WHERE p."id" = "StoryTask"."taskId")) WITH CHECK (EXISTS (SELECT 1 FROM "Task" p WHERE p."id" = "StoryTask"."taskId"))
--> statement-breakpoint
ALTER TABLE "ChatMessage" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ChatMessage" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ChatMessage_parent" ON "ChatMessage"
--> statement-breakpoint
CREATE POLICY "ChatMessage_parent" ON "ChatMessage" FOR ALL USING (EXISTS (SELECT 1 FROM "Conversation" p WHERE p."id" = "ChatMessage"."conversationId")) WITH CHECK (EXISTS (SELECT 1 FROM "Conversation" p WHERE p."id" = "ChatMessage"."conversationId"))
--> statement-breakpoint
ALTER TABLE "FoodItem" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "FoodItem" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_read" ON "FoodItem"
--> statement-breakpoint
CREATE POLICY "FoodItem_read" ON "FoodItem" FOR SELECT USING ("ownerUserId" IS NULL OR "ownerUserId" = app_uid())
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_owner_insert" ON "FoodItem"
--> statement-breakpoint
CREATE POLICY "FoodItem_owner_insert" ON "FoodItem" FOR INSERT WITH CHECK ("ownerUserId" = app_uid())
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_owner_update" ON "FoodItem"
--> statement-breakpoint
CREATE POLICY "FoodItem_owner_update" ON "FoodItem" FOR UPDATE USING ("ownerUserId" = app_uid()) WITH CHECK ("ownerUserId" = app_uid())
--> statement-breakpoint
DROP POLICY IF EXISTS "FoodItem_owner_delete" ON "FoodItem"
--> statement-breakpoint
CREATE POLICY "FoodItem_owner_delete" ON "FoodItem" FOR DELETE USING ("ownerUserId" = app_uid())
--> statement-breakpoint
ALTER TABLE "Team" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "Team" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_read" ON "Team"
--> statement-breakpoint
CREATE POLICY "Team_read" ON "Team" FOR SELECT USING ("creatorId" = app_uid() OR app_is_team_member("id") OR app_has_invitation("id"))
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_insert" ON "Team"
--> statement-breakpoint
CREATE POLICY "Team_insert" ON "Team" FOR INSERT WITH CHECK ("creatorId" = app_uid())
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_member_update" ON "Team"
--> statement-breakpoint
CREATE POLICY "Team_member_update" ON "Team" FOR UPDATE USING (app_is_team_member("id")) WITH CHECK (app_is_team_member("id"))
--> statement-breakpoint
DROP POLICY IF EXISTS "Team_member_delete" ON "Team"
--> statement-breakpoint
CREATE POLICY "Team_member_delete" ON "Team" FOR DELETE USING ("creatorId" = app_uid() OR app_is_team_member("id"))
--> statement-breakpoint
ALTER TABLE "TeamMember" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_read" ON "TeamMember"
--> statement-breakpoint
CREATE POLICY "TeamMember_read" ON "TeamMember" FOR SELECT USING ("userId" = app_uid() OR app_is_team_member("teamId"))
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_insert" ON "TeamMember"
--> statement-breakpoint
CREATE POLICY "TeamMember_insert" ON "TeamMember" FOR INSERT WITH CHECK ("userId" = app_uid() OR app_is_team_member("teamId"))
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_update" ON "TeamMember"
--> statement-breakpoint
CREATE POLICY "TeamMember_update" ON "TeamMember" FOR UPDATE USING (app_is_team_member("teamId")) WITH CHECK (app_is_team_member("teamId"))
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMember_delete" ON "TeamMember"
--> statement-breakpoint
CREATE POLICY "TeamMember_delete" ON "TeamMember" FOR DELETE USING ("userId" = app_uid() OR app_is_team_member("teamId"))
--> statement-breakpoint
ALTER TABLE "TeamInvitation" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "TeamInvitation" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamInvitation_party" ON "TeamInvitation"
--> statement-breakpoint
CREATE POLICY "TeamInvitation_party" ON "TeamInvitation" FOR ALL USING ("inviterId" = app_uid() OR "inviteeId" = app_uid() OR app_is_team_member("teamId")) WITH CHECK ("inviterId" = app_uid() OR "inviteeId" = app_uid() OR app_is_team_member("teamId"))
--> statement-breakpoint
ALTER TABLE "TeamMemberPermission" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "TeamMemberPermission" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "TeamMemberPermission_team" ON "TeamMemberPermission"
--> statement-breakpoint
CREATE POLICY "TeamMemberPermission_team" ON "TeamMemberPermission" FOR ALL USING ("userId" = app_uid() OR app_is_team_member("teamId")) WITH CHECK ("userId" = app_uid() OR app_is_team_member("teamId"))
--> statement-breakpoint
ALTER TABLE "DataKey" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "DataKey" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "DataKey_owner" ON "DataKey"
--> statement-breakpoint
CREATE POLICY "DataKey_owner" ON "DataKey" FOR ALL USING (("ownerType" = 'user' AND "ownerId" = app_uid()) OR ("ownerType" = 'team' AND app_is_team_member("ownerId"))) WITH CHECK (("ownerType" = 'user' AND "ownerId" = app_uid()) OR ("ownerType" = 'team' AND app_is_team_member("ownerId")))
