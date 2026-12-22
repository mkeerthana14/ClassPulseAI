import React, { useEffect, useState } from 'react'
import { Search, Plus, Edit3, Trash2, Users, BookOpen, Building2 } from 'lucide-react'
import api, { extractErrorMessage } from '../services/api'
import { useToast } from '../components/Toast'
import Badge from '../components/Badge'
import Modal from '../components/Modal'
import LoadingSpinner from '../components/LoadingSpinner'

export default function StudentsPage() {
  const { showToast } = useToast()
  const [students, setStudents] = useState([])
  const [classrooms, setClassrooms] = useState([])
  const [subjects, setSubjects] = useState([])
  const [search, setSearch] = useState('')
  const [classroomFilter, setClassroomFilter] = useState('')
  const [loading, setLoading] = useState(true)

  const [studentModal, setStudentModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [studentForm, setStudentForm] = useState({ name: '', email: '', roll_number: '', classroom_id: '', department: 'Computer Science', year: 3 })

  const [classModal, setClassModal] = useState(false)
  const [classForm, setClassForm] = useState({ name: '', code: '', department: 'Computer Science', semester: 'Semester 5' })

  const [subjModal, setSubjModal] = useState(false)
  const [subjForm, setSubjForm] = useState({ name: '', code: '', classroom_id: '', credits: 4 })

  const loadData = async (q = search, cid = classroomFilter) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set('search', q.trim())
      if (cid) params.set('classroom_id', cid)

      const [stRes, cRes, sRes] = await Promise.all([
        api.get(`/students?${params.toString()}`),
        api.get('/classrooms'),
        api.get('/subjects'),
      ])
      setStudents(stRes.data.students || [])
      setClassrooms(cRes.data.classrooms || [])
      setSubjects(sRes.data.subjects || [])
      if (cRes.data.classrooms?.length) {
        const defaultCid = String(cRes.data.classrooms[0].id)
        setStudentForm((p) => ({ ...p, classroom_id: p.classroom_id || defaultCid }))
        setSubjForm((p) => ({ ...p, classroom_id: p.classroom_id || defaultCid }))
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openAdd = () => {
    setEditing(null)
    setStudentForm({
      name: '',
      email: '',
      roll_number: '',
      classroom_id: classrooms[0] ? String(classrooms[0].id) : '',
      department: 'Computer Science',
      year: 3,
    })
    setStudentModal(true)
  }

  const openEdit = (st) => {
    setEditing(st)
    setStudentForm({
      name: st.name,
      email: st.email,
      roll_number: st.roll_number,
      classroom_id: st.classroom_id ? String(st.classroom_id) : '',
      department: st.department,
      year: st.year,
    })
    setStudentModal(true)
  }

  const saveStudent = async (e) => {
    e.preventDefault()
    try {
      const payload = { ...studentForm, classroom_id: studentForm.classroom_id ? Number(studentForm.classroom_id) : null, year: Number(studentForm.year) }
      if (editing) {
        await api.put(`/students/${editing.id}`, payload)
        showToast('Student updated!', 'success')
      } else {
        await api.post('/students', payload)
        showToast('Student added!', 'success')
      }
      setStudentModal(false)
      loadData()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const removeStudent = async (st) => {
    if (!window.confirm(`Remove ${st.name} (${st.roll_number})?`)) return
    try {
      await api.delete(`/students/${st.id}`)
      showToast('Student removed.', 'success')
      loadData()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const saveClassroom = async (e) => {
    e.preventDefault()
    try {
      await api.post('/classrooms', classForm)
      showToast('Classroom created!', 'success')
      setClassModal(false)
      setClassForm({ name: '', code: '', department: 'Computer Science', semester: 'Semester 5' })
      loadData()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  const saveSubject = async (e) => {
    e.preventDefault()
    try {
      await api.post('/subjects', { ...subjForm, classroom_id: Number(subjForm.classroom_id), credits: Number(subjForm.credits) })
      showToast('Subject created!', 'success')
      setSubjModal(false)
      setSubjForm((p) => ({ ...p, name: '', code: '' }))
      loadData()
    } catch (err) {
      showToast(extractErrorMessage(err), 'error')
    }
  }

  if (loading) return <LoadingSpinner label="Loading students & classrooms..." />

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172554] dark:text-white">Students &amp; Classrooms</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Manage student records, classrooms, and subjects dynamically.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setClassModal(true)} className="cp-btn-secondary py-2"><Building2 className="w-4 h-4" /> Classroom</button>
          <button onClick={() => setSubjModal(true)} className="cp-btn-secondary py-2"><BookOpen className="w-4 h-4" /> Subject</button>
          <button onClick={openAdd} className="cp-btn-primary py-2"><Plus className="w-4 h-4" /> Add Student</button>
        </div>
      </div>

      {/* Classroom & Subject Pills */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="cp-card p-4 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Classrooms ({classrooms.length})</p>
          <div className="flex flex-wrap gap-2">
            {classrooms.map((c) => (
              <Badge key={c.id} variant="blue">{c.name} · {c.student_count} students</Badge>
            ))}
          </div>
        </div>
        <div className="cp-card p-4 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Subjects ({subjects.length})</p>
          <div className="flex flex-wrap gap-2">
            {subjects.map((s) => (
              <Badge key={s.id} variant="purple">{s.code}: {s.name}</Badge>
            ))}
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="cp-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            className="cp-input pl-10"
            placeholder="Search by name, roll number, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData(e.target.value, classroomFilter)}
          />
        </div>
        <select
          className="cp-input sm:w-56"
          value={classroomFilter}
          onChange={(e) => {
            setClassroomFilter(e.target.value)
            loadData(search, e.target.value)
          }}
        >
          <option value="">All Classrooms</option>
          {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button onClick={() => loadData(search, classroomFilter)} className="cp-btn-primary py-2">Filter</button>
      </div>

      {/* Students Table */}
      <div className="cp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Roll No</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Classroom</th>
                <th className="px-5 py-3">Attendance</th>
                <th className="px-5 py-3">Quizzes / Polls</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {students.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-[#172554] dark:text-blue-300">{st.roll_number}</td>
                  <td className="px-5 py-3">
                    <p className="font-semibold text-[#172554] dark:text-white">{st.name}</p>
                    <p className="text-xs text-slate-500">{st.email}</p>
                  </td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{st.classroom_name}</td>
                  <td className="px-5 py-3">
                    {st.attendance_pct != null ? (
                      <Badge variant={st.attendance_pct >= 75 ? 'green' : 'red'}>
                        {st.attendance_pct}% ({st.attendance_present}/{st.attendance_total})
                      </Badge>
                    ) : <Badge variant="slate">No sessions</Badge>}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                    {st.quiz_count} quizzes · {st.poll_count} polls
                  </td>
                  <td className="px-5 py-3 text-right space-x-2">
                    <button onClick={() => openEdit(st)} className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#2563EB]"><Edit3 className="w-4 h-4" /></button>
                    <button onClick={() => removeStudent(st)} className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-[#DC2626]"><Trash2 className="w-4 h-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Student Modal */}
      <Modal open={studentModal} onClose={() => setStudentModal(false)} title={editing ? 'Edit Student' : 'Add New Student'}>
        <form onSubmit={saveStudent} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div><label className="cp-label">Full Name</label><input className="cp-input" value={studentForm.name} onChange={(e) => setStudentForm((p) => ({ ...p, name: e.target.value }))} required /></div>
            <div><label className="cp-label">Roll Number</label><input className="cp-input" value={studentForm.roll_number} onChange={(e) => setStudentForm((p) => ({ ...p, roll_number: e.target.value }))} required /></div>
          </div>
          <div><label className="cp-label">Email</label><input type="email" className="cp-input" value={studentForm.email} onChange={(e) => setStudentForm((p) => ({ ...p, email: e.target.value }))} required /></div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="cp-label">Classroom</label>
              <select className="cp-input" value={studentForm.classroom_id} onChange={(e) => setStudentForm((p) => ({ ...p, classroom_id: e.target.value }))}>
                {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="cp-label">Department</label><input className="cp-input" value={studentForm.department} onChange={(e) => setStudentForm((p) => ({ ...p, department: e.target.value }))} /></div>
          </div>
          <button type="submit" className="cp-btn-primary w-full">{editing ? 'Save Changes' : 'Add Student'}</button>
        </form>
      </Modal>

      <Modal open={classModal} onClose={() => setClassModal(false)} title="Create Classroom">
        <form onSubmit={saveClassroom} className="space-y-4">
          <div><label className="cp-label">Classroom Name</label><input className="cp-input" placeholder="e.g. Data Science Lab" value={classForm.name} onChange={(e) => setClassForm((p) => ({ ...p, name: e.target.value }))} required /></div>
          <div><label className="cp-label">Code</label><input className="cp-input" placeholder="e.g. DS-6A" value={classForm.code} onChange={(e) => setClassForm((p) => ({ ...p, code: e.target.value }))} required /></div>
          <button type="submit" className="cp-btn-primary w-full">Create Classroom</button>
        </form>
      </Modal>

      <Modal open={subjModal} onClose={() => setSubjModal(false)} title="Create Subject">
        <form onSubmit={saveSubject} className="space-y-4">
          <div><label className="cp-label">Subject Name</label><input className="cp-input" placeholder="e.g. Deep Learning" value={subjForm.name} onChange={(e) => setSubjForm((p) => ({ ...p, name: e.target.value }))} required /></div>
          <div><label className="cp-label">Code</label><input className="cp-input" placeholder="e.g. CS504" value={subjForm.code} onChange={(e) => setSubjForm((p) => ({ ...p, code: e.target.value }))} required /></div>
          <div>
            <label className="cp-label">Classroom</label>
            <select className="cp-input" value={subjForm.classroom_id} onChange={(e) => setSubjForm((p) => ({ ...p, classroom_id: e.target.value }))}>
              {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <button type="submit" className="cp-btn-purple w-full">Create Subject</button>
        </form>
      </Modal>
    </div>
  )
}
