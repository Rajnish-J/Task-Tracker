CREATE TABLE "DataKey" (
	"ownerType" text NOT NULL,
	"ownerId" text NOT NULL,
	"wrappedKey" text NOT NULL,
	"kekVersion" integer NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "DataKey_ownerType_ownerId_pk" PRIMARY KEY("ownerType","ownerId")
);
