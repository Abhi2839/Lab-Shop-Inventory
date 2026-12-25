const mongoose = require('mongoose');
const { getStockStatus, isLowStock } = require('../utils/inventoryRules');

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
      maxlength: [160, 'Item name cannot exceed 160 characters'],
    },
    sku: {
      type: String,
      required: [true, 'SKU is required'],
      unique: true,
      trim: true,
      maxlength: [80, 'SKU cannot exceed 80 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: [80, 'Category cannot exceed 80 characters'],
      index: true,
    },
    location: {
      type: String,
      required: [true, 'Location is required'],
      trim: true,
      maxlength: [120, 'Location cannot exceed 120 characters'],
      index: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0, 'Quantity cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be a non-negative integer',
      },
    },
    reorderLevel: {
      type: Number,
      required: [true, 'Reorder level is required'],
      min: [0, 'Reorder level cannot be negative'],
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Reorder level must be a non-negative integer',
      },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

itemSchema.virtual('isLowStock').get(function computeLowStock() {
  return isLowStock(this.quantity, this.reorderLevel);
});

itemSchema.virtual('stockStatus').get(function computeStockStatus() {
  return getStockStatus(this.quantity, this.reorderLevel);
});

module.exports = mongoose.model('Item', itemSchema);
