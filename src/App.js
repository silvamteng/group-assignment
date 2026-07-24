import React, { useState, useEffect } from 'react';
import { db, storage } from './firebase';
import {
  collection,
  onSnapshot,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';

// --- MAIN APP COMPONENT ---
export default function App() {
  const [view, setView] = useState('login'); // 'login', 'lecturer', 'student'
  const [currentUser, setCurrentUser] = useState(null);

  // Real-time Cloud Database State
  const [students, setStudents] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Real-Time Firebase Sync Listeners
  useEffect(() => {
    // 1. Listen for real-time Student database updates
    const unsubscribeStudents = onSnapshot(
      collection(db, 'students'),
      (snapshot) => {
        const studentData = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setStudents(studentData);
        setLoading(false);
      },
      (error) => {
        console.error('Firestore Student Error:', error);
        setLoading(false);
      }
    );

    // 2. Listen for real-time Assignment database updates
    const unsubscribeAssignments = onSnapshot(
      collection(db, 'assignments'),
      (snapshot) => {
        const assignmentData = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setAssignments(assignmentData);
      },
      (error) => {
        console.error('Firestore Assignment Error:', error);
      }
    );

    return () => {
      unsubscribeStudents();
      unsubscribeAssignments();
    };
  }, []);

  // Compute stats dynamically from real-time student list
  const stats = {
    totalLogins: students.reduce((acc, s) => acc + (s.logins || 0), 0),
    totalPreviews: students.reduce((acc, s) => acc + (s.previews || 0), 0),
  };

  // --- Handlers ---
  const handleStudentLogin = async (regNo) => {
    if (!regNo.trim()) {
      alert('Please enter a Registration Number.');
      return;
    }

    const cleanReg = regNo.trim().toUpperCase();
    const student = students.find((s) => s.regNo === cleanReg);

    if (student) {
      if (!student.active) {
        alert('This account is deactivated. Contact the lecturer.');
        return;
      }

      // Record Login Event in Real-Time Database
      try {
        const studentRef = doc(db, 'students', student.id);
        await updateDoc(studentRef, {
          logins: (student.logins || 0) + 1,
        });
      } catch (err) {
        console.error('Error updating login count:', err);
      }

      setCurrentUser(student);
      setView('student');
    } else {
      alert('Invalid Registration Number. Format example: ELMA/MBY.25/0001');
    }
  };

  const handleLecturerLogin = () => {
    setCurrentUser({ role: 'lecturer' });
    setView('lecturer');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setView('login');
  };

  const incrementPreviewStat = async (studentId, currentPreviews) => {
    try {
      const studentRef = doc(db, 'students', studentId);
      await updateDoc(studentRef, {
        previews: (currentPreviews || 0) + 1,
      });
    } catch (err) {
      console.error('Error updating preview count:', err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <p className="text-xl font-semibold text-blue-900">
          Connecting to Real-time Database...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans">
      {/* Header */}
      <header className="bg-blue-900 text-white p-4 shadow-md flex justify-between items-center">
        <h1 className="text-xl font-bold">Academic Assessment Portal</h1>
        {currentUser && (
          <div className="flex items-center gap-4">
            <span className="text-sm">
              Logged in as:{' '}
              {currentUser.role === 'lecturer'
                ? 'Lecturer'
                : currentUser.fullName}
            </span>
            <button
              onClick={handleLogout}
              className="bg-red-600 px-3 py-1 rounded text-sm hover:bg-red-500 font-semibold transition"
            >
              Logout
            </button>
          </div>
        )}
      </header>

      {/* Main Content View */}
      <main className="p-6">
        {view === 'login' && (
          <LoginView
            onStudentLogin={handleStudentLogin}
            onLecturerLogin={handleLecturerLogin}
          />
        )}
        {view === 'lecturer' && (
          <LecturerView
            students={students}
            assignments={assignments}
            stats={stats}
          />
        )}
        {view === 'student' && (
          <StudentView
            assignments={assignments}
            student={currentUser}
            onPreview={() =>
              incrementPreviewStat(currentUser.id, currentUser.previews)
            }
          />
        )}
      </main>
    </div>
  );
}

// --- LOGIN COMPONENT ---
function LoginView({ onStudentLogin, onLecturerLogin }) {
  const [regNo, setRegNo] = useState('');
  const [lecturerPassword, setLecturerPassword] = useState('');

  const handleLecturerSubmit = (e) => {
    e.preventDefault();
    if (lecturerPassword === '@2026Admin') {
      onLecturerLogin();
    } else {
      alert('Incorrect Lecturer Password. Please try again.');
    }
  };

  const handleStudentSubmit = (e) => {
    e.preventDefault();
    onStudentLogin(regNo);
  };

  return (
    <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 mt-10">
      {/* Student Login Card */}
      <div className="bg-white p-8 rounded-lg shadow-md border-t-4 border-blue-600 flex flex-col justify-between">
        <div>
          <h2 className="text-2xl font-bold mb-2">Student Access</h2>
          <p className="text-sm text-gray-500 mb-6">
            Login using your Registration Number (e.g., ELMA/MBY.25/0001).
            Password not required.
          </p>
        </div>
        <form onSubmit={handleStudentSubmit} className="flex flex-col gap-4">
          <input
            type="text"
            placeholder="Registration Number"
            className="border p-3 rounded uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
            value={regNo}
            onChange={(e) => setRegNo(e.target.value.toUpperCase())}
          />
          <button
            type="submit"
            className="bg-blue-600 text-white p-3 rounded font-bold hover:bg-blue-700 transition"
          >
            Access Portal
          </button>
        </form>
      </div>

      {/* Lecturer Login Card */}
      <div className="bg-white p-8 rounded-lg shadow-md border-t-4 border-green-600 flex flex-col justify-between">
        <div>
          <h2 className="text-2xl font-bold mb-2">Lecturer Portal</h2>
          <p className="text-sm text-gray-500 mb-6">
            Enter your lecturer password to access portal controls.
          </p>
        </div>
        <form onSubmit={handleLecturerSubmit} className="flex flex-col gap-4">
          <input
            type="password"
            placeholder="Enter Password"
            className="border p-3 rounded focus:outline-none focus:ring-2 focus:ring-green-600"
            value={lecturerPassword}
            onChange={(e) => setLecturerPassword(e.target.value)}
          />
          <button
            type="submit"
            className="bg-green-600 text-white p-3 rounded font-bold hover:bg-green-700 transition w-full"
          >
            Lecturer Login
          </button>
        </form>
      </div>
    </div>
  );
}

// --- LECTURER DASHBOARD COMPONENT ---
function LecturerView({ students, assignments, stats }) {
  const [activeTab, setActiveTab] = useState('dashboard');

  return (
    <div className="max-w-6xl mx-auto">
      {/* Navigation Tabs */}
      <div className="flex gap-2 mb-6 border-b pb-2">
        {['dashboard', 'students', 'assignments'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 capitalize font-semibold rounded-t-lg transition ${
              activeTab === tab
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && (
        <LecturerDashboard stats={stats} students={students} />
      )}
      {activeTab === 'students' && <StudentManager students={students} />}
      {activeTab === 'assignments' && (
        <AssignmentManager assignments={assignments} />
      )}
    </div>
  );
}

// Sub-Component: Lecturer Dashboard Overview
function LecturerDashboard({ stats, students }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-blue-100 p-6 rounded-lg text-center shadow">
          <h3 className="text-lg font-bold text-blue-900">Total Students</h3>
          <p className="text-3xl font-black text-blue-700">{students.length}</p>
        </div>
        <div className="bg-green-100 p-6 rounded-lg text-center shadow">
          <h3 className="text-lg font-bold text-green-900">Active Students</h3>
          <p className="text-3xl font-black text-green-700">
            {students.filter((s) => s.active).length}
          </p>
        </div>
        <div className="bg-purple-100 p-6 rounded-lg text-center shadow">
          <h3 className="text-lg font-bold text-purple-900">Total Logins</h3>
          <p className="text-3xl font-black text-purple-700">
            {stats.totalLogins}
          </p>
        </div>
        <div className="bg-orange-100 p-6 rounded-lg text-center shadow">
          <h3 className="text-lg font-bold text-orange-900">Total Previews</h3>
          <p className="text-3xl font-black text-orange-700">
            {stats.totalPreviews}
          </p>
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg shadow mt-6">
        <h3 className="text-xl font-bold mb-4 border-b pb-2">
          Real-time Student Activity Log
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-100">
                <th className="p-3 border-b">Reg Number</th>
                <th className="p-3 border-b">Full Name</th>
                <th className="p-3 border-b">Logins</th>
                <th className="p-3 border-b">Previews</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50 border-b">
                  <td className="p-3 font-mono text-sm">{s.regNo}</td>
                  <td className="p-3">{s.fullName}</td>
                  <td className="p-3">{s.logins || 0}</td>
                  <td className="p-3">{s.previews || 0}</td>
                </tr>
              ))}
              {students.length === 0 && (
                <tr>
                  <td colSpan="4" className="p-4 text-center text-gray-500">
                    No students registered yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// Sub-Component: Student Directory & Management (Real-time Firestore CRUD)
function StudentManager({ students }) {
  const [form, setForm] = useState({
    id: null,
    fullName: '',
    regNo: '',
    sex: 'M',
    program: '',
  });
  const [isEditing, setIsEditing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Bulk CSV Upload to Firestore
  const handleCSVUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    const reader = new FileReader();

    reader.onload = async (event) => {
      const text = event.target.result;
      const rows = text.split('\n').filter((row) => row.trim() !== '');
      let startIdx = rows[0].toLowerCase().includes('reg') ? 1 : 0;
      let count = 0;

      for (let i = startIdx; i < rows.length; i++) {
        const cols = rows[i].split(',').map((c) => c.trim());
        if (cols.length >= 4) {
          await addDoc(collection(db, 'students'), {
            fullName: cols[0],
            regNo: cols[1].toUpperCase(),
            sex: cols[2],
            program: cols[3],
            active: true,
            logins: 0,
            previews: 0,
          });
          count++;
        }
      }
      setIsUploading(false);
      alert(`${count} students successfully registered in real-time!`);
      e.target.value = null;
    };

    reader.readAsText(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        const studentRef = doc(db, 'students', form.id);
        await updateDoc(studentRef, {
          fullName: form.fullName,
          regNo: form.regNo.toUpperCase(),
          sex: form.sex,
          program: form.program,
        });
        setIsEditing(false);
      } else {
        await addDoc(collection(db, 'students'), {
          fullName: form.fullName,
          regNo: form.regNo.toUpperCase(),
          sex: form.sex,
          program: form.program,
          active: true,
          logins: 0,
          previews: 0,
        });
      }
      setForm({ id: null, fullName: '', regNo: '', sex: 'M', program: '' });
    } catch (err) {
      console.error('Error saving student:', err);
      alert('Failed to save student record.');
    }
  };

  const handleEdit = (student) => {
    setForm(student);
    setIsEditing(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this student?')) {
      await deleteDoc(doc(db, 'students', id));
    }
  };

  const handleToggleActive = async (student) => {
    const studentRef = doc(db, 'students', student.id);
    await updateDoc(studentRef, { active: !student.active });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Registration Form */}
      <div className="bg-white p-6 rounded-lg shadow col-span-1 h-fit">
        <h3 className="text-xl font-bold mb-4">
          {isEditing ? 'Edit Student' : 'Register Student'}
        </h3>
        <form onSubmit={handleSave} className="space-y-4">
          <input
            required
            type="text"
            placeholder="Full Name"
            className="w-full border p-2 rounded"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          />

          <input
            required
            type="text"
            placeholder="Reg No (e.g. ELMA/MBY.25/0001)"
            className="w-full border p-2 rounded uppercase"
            value={form.regNo}
            onChange={(e) =>
              setForm({ ...form, regNo: e.target.value.toUpperCase() })
            }
          />

          <select
            className="w-full border p-2 rounded"
            value={form.sex}
            onChange={(e) => setForm({ ...form, sex: e.target.value })}
          >
            <option value="M">Male</option>
            <option value="F">Female</option>
          </select>

          <input
            required
            type="text"
            placeholder="Program"
            className="w-full border p-2 rounded"
            value={form.program}
            onChange={(e) => setForm({ ...form, program: e.target.value })}
          />

          <button
            type="submit"
            className="w-full bg-blue-600 text-white p-2 rounded hover:bg-blue-700 font-semibold transition"
          >
            {isEditing ? 'Update Student' : 'Register Individual'}
          </button>

          {isEditing && (
            <button
              type="button"
              onClick={() => {
                setIsEditing(false);
                setForm({
                  id: null,
                  fullName: '',
                  regNo: '',
                  sex: 'M',
                  program: '',
                });
              }}
              className="w-full bg-gray-400 text-white p-2 rounded mt-2"
            >
              Cancel Edit
            </button>
          )}
        </form>

        <div className="mt-8 border-t pt-4">
          <h4 className="font-bold mb-2">Bulk Register (CSV)</h4>
          <p className="text-xs text-gray-500 mb-2">
            Format: Full Name, RegNo, Sex, Program
          </p>
          <input
            type="file"
            accept=".csv"
            onChange={handleCSVUpload}
            disabled={isUploading}
            className="w-full text-sm"
          />
          {isUploading && (
            <p className="text-xs text-blue-600 mt-1">
              Processing CSV batch...
            </p>
          )}
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white p-6 rounded-lg shadow col-span-1 lg:col-span-2">
        <h3 className="text-xl font-bold mb-4">Student Directory</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-gray-100">
                <th className="p-2 border-b">Reg No</th>
                <th className="p-2 border-b">Name</th>
                <th className="p-2 border-b">Sex</th>
                <th className="p-2 border-b">Program</th>
                <th className="p-2 border-b">Status</th>
                <th className="p-2 border-b text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50 border-b">
                  <td className="p-2 font-mono">{s.regNo}</td>
                  <td className="p-2">{s.fullName}</td>
                  <td className="p-2">{s.sex}</td>
                  <td className="p-2">{s.program}</td>
                  <td className="p-2">
                    <span
                      className={`px-2 py-1 rounded text-xs text-white ${
                        s.active ? 'bg-green-500' : 'bg-red-500'
                      }`}
                    >
                      {s.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-2 text-right space-x-2">
                    <button
                      onClick={() => handleEdit(s)}
                      className="text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleToggleActive(s)}
                      className="text-orange-600 hover:underline"
                    >
                      {s.active ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      onClick={() => handleDelete(s.id)}
                      className="text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {students.length === 0 && (
                <tr>
                  <td colSpan="6" className="p-4 text-center text-gray-500">
                    No students found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// Sub-Component: Assignment Upload & Management (Firebase Storage & Firestore)
function AssignmentManager({ assignments }) {
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || file.type !== 'application/pdf') {
      alert('Please upload a valid PDF file.');
      return;
    }

    setUploading(true);
    try {
      // 1. Upload PDF file to Firebase Cloud Storage
      const storagePath = `assignments/${Date.now()}_${file.name}`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, file);
      const pdfUrl = await getDownloadURL(storageRef);

      // 2. Add assignment record to Firestore Database
      await addDoc(collection(db, 'assignments'), {
        title: title || file.name,
        pdfUrl: pdfUrl,
        storagePath: storagePath,
        uploadDate: new Date().toLocaleDateString(),
      });

      setTitle('');
      e.target.value = null;
      alert('Assignment published in real-time!');
    } catch (error) {
      console.error('Error uploading assignment:', error);
      alert(
        'Failed to upload assignment. Please check Firebase storage permissions.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (assignment) => {
    if (window.confirm('Delete this assignment permanently?')) {
      try {
        // 1. Delete file from Storage
        if (assignment.storagePath) {
          const fileRef = ref(storage, assignment.storagePath);
          await deleteObject(fileRef).catch((err) =>
            console.log('Storage delete note:', err)
          );
        }
        // 2. Delete document from Firestore
        await deleteDoc(doc(db, 'assignments', assignment.id));
      } catch (err) {
        console.error('Error deleting assignment:', err);
      }
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div className="bg-white p-6 rounded-lg shadow col-span-1 h-fit">
        <h3 className="text-xl font-bold mb-4">Upload Assignment</h3>
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Assignment Title (Optional)"
            className="w-full border p-2 rounded"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="border-2 border-dashed border-gray-300 rounded p-6 text-center">
            <p className="text-sm text-gray-500 mb-2">
              Select a PDF file to upload
            </p>
            <input
              type="file"
              accept="application/pdf"
              onChange={handleFileUpload}
              disabled={uploading}
              className="w-full text-sm"
            />
            {uploading && (
              <p className="text-xs text-blue-600 mt-2 font-semibold">
                Uploading PDF to Cloud Storage...
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg shadow col-span-1 md:col-span-2">
        <h3 className="text-xl font-bold mb-4">Uploaded Assignments</h3>
        <div className="space-y-4">
          {assignments.map((a) => (
            <div
              key={a.id}
              className="flex justify-between items-center border p-4 rounded bg-gray-50"
            >
              <div>
                <h4 className="font-bold text-lg text-blue-800">{a.title}</h4>
                <p className="text-xs text-gray-500">
                  Uploaded: {a.uploadDate}
                </p>
              </div>
              <div className="space-x-3">
                <button
                  onClick={() => setPreviewFile(a.pdfUrl)}
                  className="bg-blue-100 text-blue-700 px-3 py-1 rounded hover:bg-blue-200 font-semibold"
                >
                  Preview
                </button>
                <button
                  onClick={() => handleDelete(a)}
                  className="bg-red-100 text-red-700 px-3 py-1 rounded hover:bg-red-200 font-semibold"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
          {assignments.length === 0 && (
            <p className="text-gray-500">No assignments uploaded yet.</p>
          )}
        </div>
      </div>

      {previewFile && (
        <PdfPreviewModal
          fileUrl={previewFile}
          onClose={() => setPreviewFile(null)}
          allowDownload={true}
        />
      )}
    </div>
  );
}

// --- STUDENT PORTAL COMPONENT ---
function StudentView({ assignments, student, onPreview }) {
  const [previewFile, setPreviewFile] = useState(null);

  const handlePreview = (url) => {
    onPreview();
    setPreviewFile(url);
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white p-6 rounded-lg shadow mb-6 border-l-4 border-blue-600">
        <h2 className="text-2xl font-bold">Welcome, {student.fullName}</h2>
        <p className="text-gray-600">
          Reg No: <span className="font-mono">{student.regNo}</span> | Program:{' '}
          {student.program}
        </p>
      </div>

      <h3 className="text-xl font-bold mb-4">Available Assignments</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assignments.map((a) => (
          <div
            key={a.id}
            className="bg-white border p-5 rounded-lg shadow-sm flex flex-col justify-between"
          >
            <div>
              <h4 className="font-bold text-lg text-gray-800 mb-1">
                {a.title}
              </h4>
              <p className="text-xs text-gray-400 mb-4">
                Posted: {a.uploadDate}
              </p>
            </div>
            <button
              onClick={() => handlePreview(a.pdfUrl)}
              className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 font-semibold transition"
            >
              Preview Assignment
            </button>
          </div>
        ))}
        {assignments.length === 0 && (
          <p className="text-gray-500 col-span-2">
            No assignments available currently.
          </p>
        )}
      </div>

      {previewFile && (
        <PdfPreviewModal
          fileUrl={previewFile}
          onClose={() => setPreviewFile(null)}
          allowDownload={false}
        />
      )}
    </div>
  );
}

// --- SECURE PDF PREVIEW MODAL COMPONENT ---
function PdfPreviewModal({ fileUrl, onClose, allowDownload }) {
  // Appends toolbar=0 to instruct browser to hide PDF save/print toolbar for students
  const secureUrl = allowDownload
    ? fileUrl
    : `${fileUrl}#toolbar=0&navpanes=0&scrollbar=0`;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center p-4 z-50">
      <div
        className="bg-white w-full max-w-5xl h-[85vh] rounded-lg shadow-2xl flex flex-col overflow-hidden relative"
        onContextMenu={(e) => {
          // Prevent Right-Click Save As for students
          if (!allowDownload) e.preventDefault();
        }}
      >
        <div className="bg-gray-800 text-white p-3 flex justify-between items-center">
          <h3 className="font-bold">
            Assignment Preview{' '}
            {allowDownload ? '(Lecturer View)' : '(Secure Student View)'}
          </h3>
          <button
            onClick={onClose}
            className="bg-red-600 px-4 py-1 rounded hover:bg-red-500 font-bold transition"
          >
            Close
          </button>
        </div>

        {/* Transparent overlay preventing drag-out on non-download view */}
        {!allowDownload && (
          <div
            className="absolute inset-0 z-10 pointer-events-none"
            style={{ marginTop: '50px' }}
          ></div>
        )}

        <iframe
          src={secureUrl}
          title="PDF Preview"
          className="w-full h-full flex-grow bg-gray-100"
          frameBorder="0"
        />
      </div>
    </div>
  );
}
