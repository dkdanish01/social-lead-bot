import mongoose, { Schema, type Model, type Document } from "mongoose";

export interface IAutomationRule extends Document {
  keyword: string;
  replyMessage: string;
  publicReplyText?: string;
  whatsappNumber: string;
  whatsappPrefillText: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AutomationRuleSchema = new Schema<IAutomationRule>(
  {
    keyword: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    replyMessage: {
      type: String,
      required: true,
    },
    publicReplyText: {
      type: String,
      trim: true,
    },
    whatsappNumber: {
      type: String,
      required: true,
      trim: true,
    },
    whatsappPrefillText: {
      type: String,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const AutomationRule: Model<IAutomationRule> =
  (mongoose.models.AutomationRule as Model<IAutomationRule> | undefined) ??
  mongoose.model<IAutomationRule>("AutomationRule", AutomationRuleSchema);

export default AutomationRule;
