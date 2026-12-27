import mongoose, { Schema, type Model, type Document } from "mongoose";

export type WebhookEventStatus = "processing" | "processed" | "ignored" | "failed";

export interface IWebhookEvent extends Document {
  eventId: string;
  eventType: string;
  status: WebhookEventStatus;
  rawSummary: string;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["processing", "processed", "ignored", "failed"],
      default: "processing",
      required: true,
    },
    rawSummary: {
      type: String,
      required: true,
    },
    errorMessage: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

const WebhookEvent: Model<IWebhookEvent> =
  (mongoose.models.WebhookEvent as Model<IWebhookEvent> | undefined) ??
  mongoose.model<IWebhookEvent>("WebhookEvent", WebhookEventSchema);

export default WebhookEvent;
