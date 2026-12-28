import mongoose, { Schema, type Model, type Document, type Types } from "mongoose";

export type ContentType = "post" | "carousel" | "reel_script" | "story";
export type ContentPlatform = "instagram" | "facebook" | "linkedin" | "whatsapp";
export type ContentStatus =
  | "idea"
  | "draft"
  | "approved"
  | "scheduled"
  | "published"
  | "failed";
export type ImageTheme =
  | "dark_bold"
  | "clean_light"
  | "emerald_growth"
  | "sunset_promo"
  | "royal_navy";
export type ImageAspect = "square" | "portrait" | "story";

export interface ContentCaptions {
  instagram: string;
  facebook: string;
  linkedin: string;
  whatsapp: string;
}

export interface ContentImageConfig {
  headline: string;
  subheadline: string;
  ctaLabel: string;
  handle: string;
  theme: ImageTheme;
  aspect: ImageAspect;
}

export interface IContentItem extends Document {
  clientId: Types.ObjectId;
  title: string;
  type: ContentType;
  topic: string;
  keywordTrigger?: string;
  reelHook?: string;
  reelScript?: string;
  captions: ContentCaptions;
  hashtags: string[];
  imageConfig?: ContentImageConfig;
  mediaUrl?: string;
  platforms: ContentPlatform[];
  status: ContentStatus;
  scheduledAt?: Date;
  publishedAt?: Date;
  publishLog?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ContentItemSchema = new Schema<IContentItem>(
  {
    clientId: {
      type: Schema.Types.ObjectId,
      ref: "Client",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["post", "carousel", "reel_script", "story"],
      default: "post",
      required: true,
    },
    topic: {
      type: String,
      required: true,
      trim: true,
    },
    keywordTrigger: {
      type: String,
      uppercase: true,
      trim: true,
    },
    reelHook: {
      type: String,
      trim: true,
    },
    reelScript: {
      type: String,
    },
    captions: {
      instagram: { type: String, default: "" },
      facebook: { type: String, default: "" },
      linkedin: { type: String, default: "" },
      whatsapp: { type: String, default: "" },
    },
    hashtags: {
      type: [String],
      default: [],
    },
    imageConfig: {
      headline: { type: String, default: "" },
      subheadline: { type: String, default: "" },
      ctaLabel: { type: String, default: "" },
      handle: { type: String, default: "" },
      theme: {
        type: String,
        enum: ["dark_bold", "clean_light", "emerald_growth", "sunset_promo", "royal_navy"],
        default: "dark_bold",
      },
      aspect: {
        type: String,
        enum: ["square", "portrait", "story"],
        default: "portrait",
      },
    },
    mediaUrl: {
      type: String,
      trim: true,
    },
    platforms: {
      type: [String],
      enum: ["instagram", "facebook", "linkedin", "whatsapp"],
      default: ["instagram", "facebook", "linkedin", "whatsapp"],
    },
    status: {
      type: String,
      enum: ["idea", "draft", "approved", "scheduled", "published", "failed"],
      default: "draft",
      required: true,
      index: true,
    },
    scheduledAt: {
      type: Date,
      index: true,
    },
    publishedAt: {
      type: Date,
    },
    publishLog: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

const ContentItem: Model<IContentItem> =
  (mongoose.models.ContentItem as Model<IContentItem> | undefined) ??
  mongoose.model<IContentItem>("ContentItem", ContentItemSchema);

export default ContentItem;
