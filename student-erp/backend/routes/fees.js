const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const PDFDocument = require('pdfkit');
const { FeePayment, Student } = require('../../database/models');
const { authenticateToken, requireStaff } = require('../middleware/auth');

// GET /api/fees/receipt/:paymentId
// Generate a PDF fee receipt
router.get('/receipt/:paymentId', authenticateToken, async (req, res) => {
    try {
        const { paymentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(paymentId)) {
            return res.status(400).json({ message: 'Invalid Payment ID' });
        }

        const payment = await FeePayment.findById(paymentId)
            .populate({
                path: 'student',
                select: 'firstName lastName registrationNumber program',
                populate: {
                    path: 'program',
                    select: 'name code'
                }
            })
            .populate('feeStructure');

        if (!payment) {
            return res.status(404).json({ message: 'Payment record not found' });
        }

        // Create a new PDF document
        const doc = new PDFDocument({ size: 'A4', margin: 50 });

        // Set response headers
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=receipt_${payment.transactionId}.pdf`);

        // Pipe the PDF to the response stream
        doc.pipe(res);

        // --- Add Content to the PDF ---

        // Header
        doc.fontSize(20).font('Helvetica-Bold').text('University Name', { align: 'center' });
        doc.fontSize(16).text('Fee Receipt', { align: 'center' });
        doc.moveDown();

        // Receipt Details
        doc.fontSize(12).font('Helvetica');
        doc.text(`Receipt No: ${payment.transactionId}`);
        doc.text(`Date: ${new Date(payment.paymentDate).toLocaleDateString()}`);
        doc.moveDown();

        // Student Details
        doc.font('Helvetica-Bold').text('Student Information');
        doc.font('Helvetica');
        const student = payment.student;
        doc.text(`Name: ${student.firstName} ${student.lastName}`);
        doc.text(`Registration No: ${student.registrationNumber}`);
        doc.text(`Program: ${student.program.name} (${student.program.code})`);
        doc.moveDown();

        // Fee Breakdown Table
        doc.font('Helvetica-Bold').text('Fee Breakdown');
        const tableTop = doc.y;
        const itemX = 50;
        const amountX = 450;

        doc.font('Helvetica-Bold');
        doc.text('Description', itemX, tableTop);
        doc.text('Amount', amountX, tableTop, { align: 'right' });
        doc.font('Helvetica');
        doc.moveDown();

        const feeStructure = payment.feeStructure;
        let y = doc.y;

        const drawRow = (description, amount) => {
            doc.text(description, itemX, y);
            doc.text(`Rs. ${amount.toFixed(2)}`, amountX, y, { align: 'right' });
            y += 20;
        };

        if (feeStructure) {
            drawRow('Tuition Fee', feeStructure.tuitionFee);
            drawRow('Hostel Fee', feeStructure.hostelFee);
            drawRow('Library Fee', feeStructure.libraryFee);
            drawRow('Exam Fee', feeStructure.examFee);
        } else {
            // Fallback if fee structure is not detailed
            drawRow('Total Fees Paid', payment.amount);
        }
        
        doc.y = y; // Move cursor down past the rows
        doc.moveDown();

        // Total
        doc.font('Helvetica-Bold');
        doc.text('Total Paid', itemX);
        doc.text(`Rs. ${payment.amount.toFixed(2)}`, amountX, doc.y - 15, { align: 'right' });
        doc.moveDown(2);

        // Footer
        doc.fontSize(10).text('This is a computer-generated receipt and does not require a signature.', {
            align: 'center'
        });

        // Finalize the PDF
        doc.end();

    } catch (error) {
        console.error('Error generating PDF receipt:', error);
        res.status(500).json({ message: 'Server error while generating receipt.' });
    }
});

module.exports = router;
