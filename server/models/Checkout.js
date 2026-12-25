const mongoose = require('mongoose');
const { isCheckoutOverdue } = require('../utils/inventoryRules');

const checkoutSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: [true, 'Item reference is required'],
      index: true,
    },
    borrowerName: {
      type: String,
      required: [true, 'Borrower name is required'],
      trim: true,
      maxlength: [120, 'Borrower name cannot exceed 120 characters'],
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Checkout quantity must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'Checkout quantity must be a positive integer',
      },
    },
    checkedOutAt: {
      type: Date,
      required: [true, 'Checkout date is required'],
      default: Date.now,
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
      validate: {
        validator(value) {
          return !this.checkedOutAt || value > this.checkedOutAt;
        },
        message: 'Due date must be after the checkout date',
      },
    },
    returnedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

checkoutSchema.virtual('isOverdue').get(function computeOverdue() {
  return isCheckoutOverdue(this);
});

checkoutSchema.virtual('status').get(function computeCheckoutStatus() {
  if (this.returnedAt) return 'returned';
  return this.isOverdue ? 'overdue' : 'open';
});

checkoutSchema.index({ returnedAt: 1, dueDate: 1 });

module.exports = mongoose.model('Checkout', checkoutSchema);
