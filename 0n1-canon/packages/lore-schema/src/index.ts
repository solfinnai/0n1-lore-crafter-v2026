import { z } from "zod"

/** Common lore entity envelope */
export const LoreEntityBaseSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  schemaVersion: z.string().default("1.0.0"),
  status: z.enum(["canon", "draft", "deprecated"]),
  updatedAt: z.string(),
  supersedes: z.string().optional(),
  deprecatedBy: z.string().optional(),
  incomplete: z.boolean().optional(),
  sources: z
    .array(
      z.object({
        kind: z.enum(["harper-xlsx", "universe-report", "wiki-legacy", "crafter-canon", "manual"]),
        ref: z.string(),
      }),
    )
    .optional(),
})

export const CanonMetaSchema = z.object({
  canonVersion: z.string(),
  soulsVersion: z.string(),
  worldVersion: z.string(),
  schemaVersion: z.string(),
  mechanicsSource: z.string(),
  narrativeSource: z.string(),
  collections: z.array(z.string()),
})

// ---------------------------------------------------------------------------
// World-lore pipe (community-authored locations, factions, events, stories).
// Phase 0 scaffold — see docs/WORLD_LORE_PLAN.md. The signed envelope reuses the
// souls canonicalization (stableStringify + sha256 + EIP-191) verbatim; only the
// payload shape below is new.
// ---------------------------------------------------------------------------

export const WORLD_SUBMISSION_SCHEMA = "0n1.world-lore-submission"
export const WORLD_SUBMISSION_SCHEMA_VERSION = "1.0.0"

export const WorldEntityKind = z.enum(["location", "faction", "event", "story"])

/** Adds the "apocrypha" tier the base status enum has no slot for. */
export const WorldStatus = z.enum(["canon", "apocrypha", "draft", "deprecated"])

/** The license grant carried INSIDE the hashed core (one-way door, plan §7). */
export const WorldLicenseSchema = z.object({
  id: z.literal("0n1-ccl-1.0"),
  textHash: z.string(), // sha256 of the pinned license text the author signed
})

/** A single world-lore entity, extending the shared LoreEntityBaseSchema. */
export const WorldLoreEntitySchema = LoreEntityBaseSchema.extend({
  status: WorldStatus,
  kind: WorldEntityKind,
  title: z.string().min(1),
  body: z.string().min(1),
  // ONE typed parent pointer — cheap, high-value for validation. Not a full
  // edge graph (deferred; plan decision D1). relatesTo holds un-typed slugs.
  slotsInto: z
    .object({
      district: z.string().optional(),
      era: z.string().optional(),
      faction: z.string().optional(),
    })
    .optional(),
  relatesTo: z.array(z.string()).default([]),
  license: WorldLicenseSchema,
  sources: z
    .array(
      z.object({
        kind: z.enum([
          "harper-xlsx",
          "universe-report",
          "wiki-legacy",
          "crafter-canon",
          "manual",
          "community-submission",
        ]),
        ref: z.string(),
      }),
    )
    .optional(),
})

/** The signed submission envelope. Content hash covers { subject, lore } only. */
export const WorldLoreSubmissionSchema = z.object({
  schema: z.literal(WORLD_SUBMISSION_SCHEMA),
  schemaVersion: z.string().default(WORLD_SUBMISSION_SCHEMA_VERSION),
  submissionId: z.string(), // == "sha256:" + hash of stableStringify({ subject, lore })
  createdAt: z.string(),
  app: z.object({ name: z.string(), version: z.string() }),
  subject: z.object({
    kind: WorldEntityKind,
    slug: z.string().min(1),
  }),
  lore: WorldLoreEntitySchema,
  provenance: z.object({
    level: z.enum(["signed", "unsigned"]),
    wallet: z.string().nullable(),
    signature: z
      .object({
        type: z.literal("eip191-personal-sign"),
        contentHash: z.string(),
        message: z.string(),
        signature: z.string(),
        signedAt: z.string(),
      })
      .nullable(),
  }),
  supersedes: z.string().nullable(),
})

export const OpenSeaTraitSchema = z.object({
  trait_type: z.string(),
  value: z.union([z.string(), z.number()]),
})

export const ResolveInputSchema = z.object({
  canonVersion: z.string().optional(),
  collectionId: z.string().default("collection.eth"),
  typeId: z.string().optional(),
  domainId: z.string().nullable().optional(),
  traits: z.array(OpenSeaTraitSchema),
})

export type ResolveInput = z.infer<typeof ResolveInputSchema>
export type CanonMeta = z.infer<typeof CanonMetaSchema>
export type WorldLoreEntity = z.infer<typeof WorldLoreEntitySchema>
export type WorldLoreSubmission = z.infer<typeof WorldLoreSubmissionSchema>
