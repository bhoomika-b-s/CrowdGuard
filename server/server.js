const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { User, Report } = require('./models');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

mongoose.connect('mongodb://127.0.0.1:27017/crowdSafety')
    .then(() => console.log('✅ MongoDB Connected'))
    .catch(err => console.error(err));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadPath = 'uploads/';
        if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath);
        cb(null, uploadPath);
    },
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// --- AUTH ---
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const user = await User.findOne({ username, password });
    if (user) res.json({ success: true, role: user.role, username: user.username });
    else res.status(401).json({ success: false, message: "Invalid credentials" });
});

app.get('/api/users/staff', async (req, res) => {
    const staff = await User.find({ role: 'staff' }, 'username');
    res.json(staff);
});

// --- REPORTS & TASKS ---
app.post('/api/reports', upload.single('photo'), async (req, res) => {
    const newReport = new Report({
        description: req.body.description,
        photoPath: req.file ? `/uploads/${req.file.filename}` : null
    });
    await newReport.save();
    res.status(201).json(newReport);
});

app.get('/api/reports', async (req, res) => {
    const reports = await Report.find().sort({ timestamp: -1 });
    res.json(reports);
});
// --- DELETE ALL REPORTS FROM DATABASE ---
app.delete('/api/reports/clear-all', async (req, res) => {
    try {
        // This targets your MongoDB collection and removes everything
        await Report.deleteMany({}); 
        res.status(200).json({ message: "Database cleared" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Admin: Manual Task Assignment
app.post('/api/tasks/manual', async (req, res) => {
    const { description, assignedTo } = req.body;
    const newTask = new Report({
        description,
        assignedTo,
        status: 'assigned',
        photoPath: null
    });
    await newTask.save();
    res.status(201).json(newTask);
});

app.patch('/api/reports/:id/assign', async (req, res) => {
    const report = await Report.findByIdAndUpdate(req.params.id, { 
        assignedTo: req.body.staffUsername, 
        status: 'assigned' 
    }, { new: true });
    res.json(report);
});

app.patch('/api/reports/:id/broadcast', async (req, res) => {
    const report = await Report.findByIdAndUpdate(req.params.id, { 
        isBroadcast: true,
        status: 'broadcasted'
    }, { new: true });
    res.json(report);
});
// Route for staff to update the status of a report
app.patch('/api/reports/:id/status', async (req, res) => {
    try {
        const { status } = req.body;
        const updatedReport = await Report.findByIdAndUpdate(
            req.params.id, 
            { status: status }, 
            { new: true } // Returns the updated document
        );
        res.status(200).json(updatedReport);
    } catch (err) {
        res.status(500).json({ error: "Failed to update status: " + err.message });
    }
});

app.listen(5000, () => console.log(`🚀 Server running on http://localhost:5000`));