const mongoose = require('mongoose');

// User Model: Defines roles for Monitor and Staff logins
const userSchema = new mongoose.Schema({
    username: { type: String, unique: true, required: true },
    password: { type: String, required: true }, 
    role: { type: String, enum: ['monitor', 'staff'], required: true }
});

// Report/Task Model: Handles both Public reports and Admin manual tasks
const reportSchema = new mongoose.Schema({
    description: String,
    photoPath: { type: String, default: null },
    // NEW: Categorizes incidents by area (Gate A, Stage, etc.)
    zone: { type: String, default: 'General' }, 
    // NEW: Values will be 'Pending', 'In-Progress', or 'Resolved'
    status: { type: String, default: 'Pending' }, 
    assignedTo: { type: String, default: null },   
    isBroadcast: { type: Boolean, default: false }, 
    timestamp: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Report = mongoose.model('Report', reportSchema);

module.exports = { User, Report };