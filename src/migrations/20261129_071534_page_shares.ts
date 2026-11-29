import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_page_shares_permission" AS ENUM('view', 'edit');
  CREATE TABLE "page_shares" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"page_id" integer,
  	"user_id" integer,
  	"token" varchar NOT NULL,
  	"permission" "enum_page_shares_permission" DEFAULT 'view' NOT NULL,
  	"label" varchar,
  	"has_password" boolean DEFAULT false,
  	"password_hash" varchar,
  	"expires_at" timestamp(3) with time zone,
  	"revoked_at" timestamp(3) with time zone,
  	"view_count" numeric DEFAULT 0,
  	"last_viewed_at" timestamp(3) with time zone,
  	"edit_count" numeric DEFAULT 0,
  	"last_edited_at" timestamp(3) with time zone,
  	"failed_attempts" numeric DEFAULT 0,
  	"locked_until" timestamp(3) with time zone,
  	"uploads" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "page_shares_id" integer;
  ALTER TABLE "page_shares" ADD CONSTRAINT "page_shares_page_id_note_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."note_pages"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_shares" ADD CONSTRAINT "page_shares_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "page_shares_page_idx" ON "page_shares" USING btree ("page_id");
  CREATE INDEX "page_shares_user_idx" ON "page_shares" USING btree ("user_id");
  CREATE UNIQUE INDEX "page_shares_token_idx" ON "page_shares" USING btree ("token");
  CREATE INDEX "page_shares_updated_at_idx" ON "page_shares" USING btree ("updated_at");
  CREATE INDEX "page_shares_created_at_idx" ON "page_shares" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_page_shares_fk" FOREIGN KEY ("page_shares_id") REFERENCES "public"."page_shares"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_page_shares_id_idx" ON "payload_locked_documents_rels" USING btree ("page_shares_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "page_shares" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "page_shares" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_page_shares_fk";
  
  DROP INDEX "payload_locked_documents_rels_page_shares_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "page_shares_id";
  DROP TYPE "public"."enum_page_shares_permission";`)
}
