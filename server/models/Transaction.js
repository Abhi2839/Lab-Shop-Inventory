const mongoose = require('mongoose');

const TRANSACTION_TYPES = ['in', 'out', 'checkout', 'checkin'];

const transactionSchema = new mongoose.Schema({
  item: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Item',
    required: [true, 'Item reference is required'],
    index: true,
  },
  type: {
    type: String,
    enum: {
      values: TRANSACTION_TYPES,
      message: 'Transaction type must be one of: in, out, checkout, checkin',
    },
    required: [true, 'Transaction type is required'],
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [1, 'Transaction quantity must be at least 1'],
    validate: {
      validator: Number.isInteger,
      message: 'Transaction quantity must be a positive integer',
    },
  },
  note: {
    type: String,
    trim: true,
    default: '',
    maxlength: [500, 'Note cannot exceed 500 characters'],
  },
  createdAt: {
    type: Date,
    default: Date.now,
    immutable: true,
  },
});

transactionSchema.index({ item: 1, createdAt: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
module.exports.TRANSACTION_TYPES = TRANSACTION_TYPES;
