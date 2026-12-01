
const mongoose = require("mongoose");
const ExcelJS = require("exceljs");
const { Readable } = require("stream");

const Exam = require("../models/Exam");
const Seat = require("../models/ExamSeat");
const User = require("../models/User");

const getCellText = (value) => {
  if (value === null || value === undefined) return "";

  if (typeof value === "object") {
    if (value.text) return String(value.text).trim();

    if (value.richText) {
      return value.richText.map((part) => part.text).join("").trim();
    }

    if (value.result !== undefined) {
      return String(value.result).trim();
    }
  }

  return String(value).trim();
};

const normalizeHeader = (value) =>
  getCellText(value).toLowerCase().replace(/[^a-z0-9]/g, "");

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Read the file and validate every row.
// This function DOES NOT save anything in the database.
const prepareBulkData = async (req) => {
  const { examId } = req.body;

  if (!mongoose.isValidObjectId(examId)) {
    throw new Error("A valid exam ID is required");
  }

  if (!req.file) {
    throw new Error("Please upload an Excel or CSV file");
  }

  const extension = req.file.originalname
    .toLowerCase()
    .slice(req.file.originalname.lastIndexOf("."));

  if (![".xlsx", ".csv"].includes(extension)) {
    throw new Error("Only Excel and CSV files are supported");
  }

  const exam = await Exam.findById(examId);

  if (!exam) {
    throw new Error("Exam not found");
  }

  const workbook = new ExcelJS.Workbook();

  if (extension === ".xlsx") {
    await workbook.xlsx.load(req.file.buffer);
  } else {
    await workbook.csv.read(Readable.from([req.file.buffer]));
  }

  const worksheet = workbook.worksheets[0];

  if (!worksheet || worksheet.rowCount < 2) {
    throw new Error("File is empty or has no student rows");
  }

  const headerMap = {};

  worksheet.getRow(1).eachCell((cell, columnNumber) => {
    headerMap[normalizeHeader(cell.value)] = columnNumber;
  });

  const emailColumn = headerMap.studentemail || headerMap.email;
  const rollColumn = headerMap.rollnumber;
  const hallColumn = headerMap.hallnumber || headerMap.hall;
  const seatColumn = headerMap.seatnumber || headerMap.seat;

  if ((!emailColumn && !rollColumn) || !hallColumn || !seatColumn) {
    throw new Error(
      "Required columns: Student Email or Roll Number, Hall Number, Seat Number"
    );
  }

  const validRows = [];
  const results = [];
  const processedStudents = new Set();
  const processedSeats = new Set();

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);

    const email = emailColumn
      ? getCellText(row.getCell(emailColumn).value).toLowerCase()
      : "";

    const rollNumber = rollColumn
      ? getCellText(row.getCell(rollColumn).value).toUpperCase()
      : "";

    const hall = getCellText(row.getCell(hallColumn).value);
    const seat = getCellText(row.getCell(seatColumn).value);

    if (!email && !rollNumber && !hall && !seat) continue;

    try {
      if (!email && !rollNumber) {
        throw new Error("Student email or roll number is required");
      }

      if (!hall || !seat) {
        throw new Error("Hall number and seat number are required");
      }

      const studentFilter = {
        role: { $in: ["Student", "Student CR"] },
        isActive: true,
      };

      let emailStudent = null;
      let rollStudent = null;

      if (email) {
        emailStudent = await User.findOne({
          ...studentFilter,
          email,
        });

        if (!emailStudent) {
          throw new Error("Student email not found or inactive");
        }
      }

      if (rollNumber) {
        rollStudent = await User.findOne({
          ...studentFilter,
          rollNumber,
        });

        if (!rollStudent) {
          throw new Error("Roll number not found or inactive");
        }
      }

      if (
        emailStudent &&
        rollStudent &&
        String(emailStudent._id) !== String(rollStudent._id)
      ) {
        throw new Error(
          "Email and roll number belong to different students"
        );
      }

      const student = emailStudent || rollStudent;

      if (Number(student.year) !== Number(exam.year)) {
        throw new Error(
          `Student year ${student.year} does not match exam year ${exam.year}`
        );
      }

      const studentKey = String(student._id);

      if (processedStudents.has(studentKey)) {
        throw new Error("Student appears more than once in this file");
      }

      const seatKey = `${hall.toLowerCase()}::${seat.toLowerCase()}`;

      if (processedSeats.has(seatKey)) {
        throw new Error("Duplicate hall and seat in this file");
      }

      const conflict = await Seat.findOne({
        exam: exam._id,
        student: { $ne: student._id },
        hall: new RegExp(`^${escapeRegex(hall)}$`, "i"),
        seat: new RegExp(`^${escapeRegex(seat)}$`, "i"),
      });

      if (conflict) {
        throw new Error(
          "This seat is already assigned to another student"
        );
      }

      processedStudents.add(studentKey);
      processedSeats.add(seatKey);

      const studentData = {
        studentId: student._id,
        name: student.name,
        email: student.email,
        rollNumber: student.rollNumber,
        hall,
        seat,
      };

      validRows.push({
        row: rowNumber,
        ...studentData,
      });

      results.push({
        row: rowNumber,
        status: "valid",
        student: student.name,
        email: student.email,
        rollNumber: student.rollNumber,
        hall,
        seat,
        message: "Ready to save",
      });
    } catch (rowError) {
      results.push({
        row: rowNumber,
        status: "rejected",
        message: rowError.message,
      });
    }
  }

  return { exam, validRows, results };
};

// STEP 1: Preview only. No database changes.
const previewBulkSeats = async (req, res) => {
  try {
    const { exam, validRows, results } = await prepareBulkData(req);

    const rejectedCount = results.filter(
      (item) => item.status === "rejected"
    ).length;

    res.status(200).json({
      success: true,
      preview: true,
      message: "File validated. No seating has been saved yet.",
      exam: exam.subject,
      totalRows: results.length,
      validCount: validRows.length,
      rejectedCount,
      results,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || "Unable to preview uploaded file",
    });
  }
};

// STEP 2: Save valid rows after Admin confirmation.
const bulkAssignSeats = async (req, res) => {
  try {
    const { exam, validRows, results } = await prepareBulkData(req);

    let savedCount = 0;

    const saveResults = await Promise.all(
      validRows.map(async (item) => {
        try {
          await Seat.findOneAndUpdate(
            {
              exam: exam._id,
              student: item.studentId,
            },
            {
              hall: item.hall,
              seat: item.seat,
            },
            {
              new: true,
              upsert: true,
              runValidators: true,
            }
          );

          savedCount++;

          return {
            row: item.row,
            status: "success",
            student: item.name,
            email: item.email,
            rollNumber: item.rollNumber,
            hall: item.hall,
            seat: item.seat,
            message: "Seating saved successfully",
          };
        } catch (error) {
          return {
            row: item.row,
            status: "rejected",
            message: error.message || "Unable to save this row",
          };
        }
      })
    );

    const rejectedResults = results.filter(
      (item) => item.status === "rejected"
    );

    const finalResults = [...saveResults, ...rejectedResults].sort(
      (a, b) => a.row - b.row
    );

    res.status(200).json({
      success: true,
      message: "Bulk seating upload processed",
      exam: exam.subject,
      totalRows: finalResults.length,
      savedCount,
      rejectedCount: finalResults.length - savedCount,
      results: finalResults,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || "Unable to process uploaded file",
    });
  }
};

module.exports = {
  previewBulkSeats,
  bulkAssignSeats,
};
