import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

// ============================================================
// CUSTOMERS - Full Enterprise Version with Client‑Side Search
// ============================================================

const Customers = () => {
  const { userRole } = useAuth();

  // ----- State -----
  const [allCustomers, setAllCustomers] = useState([]); // full list from API
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [mask, setMask] = useState(true);
  const [file, setFile] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all', 'active', 'inactive'
  const [filterProfession, setFilterProfession] = useState('');

  // Inline editing state
  const [editingCell, setEditingCell] = useState(null); // { rowId, field }

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({
    country_code: '+91',
    phone_number: '',
    name: '',
    email: '',
    address: '',
    pincode: '',
    profession: '',
    notes: ''
  });

  const PAGE_SIZE = 6;
  const fileInputRef = useRef(null);

  // ----- Fetch all customers (no search, we filter client‑side) -----
  const fetchCustomers = useCallback(async () => {
    try {
      setLoading(true);
      // We fetch all customers without search; we'll filter on the frontend
      const params = {
        // We might still want to support server‑side status/profession filters if available
        // but we'll apply them client‑side as well for consistency.
        // To keep it simple, fetch all and filter client‑side.
        limit: 1000, // large enough to get all; adjust as needed
      };
      const res = await api.get('/api/customers', { params });
      setAllCustomers(res.data.data || []);
      setTotal(res.data.total || 0);
      setSelectedIds(new Set());
    } catch (err) {
      console.error('Failed to fetch customers:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // ----- Client‑side filtering and sorting -----
  const filteredAndSorted = useMemo(() => {
    let result = [...allCustomers];

    // Search across name, phone, email, profession
    const q = search.toLowerCase().trim();
    if (q) {
      result = result.filter(c =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.phone_number && c.phone_number.includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.profession && c.profession.toLowerCase().includes(q))
      );
    }

    // Status filter
    if (filterStatus === 'active') {
      result = result.filter(c => c.is_active === true);
    } else if (filterStatus === 'inactive') {
      result = result.filter(c => c.is_active === false);
    }

    // Profession filter
    if (filterProfession.trim()) {
      const prof = filterProfession.toLowerCase().trim();
      result = result.filter(c => c.profession && c.profession.toLowerCase().includes(prof));
    }

    // Sorting
    result.sort((a, b) => {
      let valA = a[sortBy] || '';
      let valB = b[sortBy] || '';
      if (sortBy === 'is_active') {
        valA = a.is_active ? 'active' : 'inactive';
        valB = b.is_active ? 'active' : 'inactive';
      }
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [allCustomers, search, filterStatus, filterProfession, sortBy, sortOrder]);

  // ----- Paginate the filtered list -----
  const totalFiltered = filteredAndSorted.length;
  const totalPages = Math.ceil(totalFiltered / PAGE_SIZE) || 1;
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, totalFiltered);
    return filteredAndSorted.slice(start, end);
  }, [filteredAndSorted, page, PAGE_SIZE]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [search, filterStatus, filterProfession, sortBy, sortOrder]);

  // Update total for display
  useEffect(() => {
    setTotal(totalFiltered);
  }, [totalFiltered]);

  // ----- Stats (based on all customers, not filtered) -----
  const stats = {
    total: allCustomers.length,
    active: allCustomers.filter(c => c.is_active).length,
    inactive: allCustomers.filter(c => !c.is_active).length,
    withEmail: allCustomers.filter(c => c.email && c.email.trim() !== '').length,
  };

  // ----- Mask Helpers -----
  const maskPhone = (phone) => {
    if (!phone) return '';
    if (!mask) return phone;
    if (phone.length <= 5) return phone;
    return phone.slice(0, 3) + '****' + phone.slice(-2);
  };

  const maskEmail = (email) => {
    if (!email) return '';
    if (!mask) return email;
    const parts = email.split('@');
    if (parts.length !== 2 || parts[0].length <= 2) return email;
    return parts[0].slice(0, 2) + '****@' + parts[1];
  };

  // ----- CRUD -----
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/api/customers/${editing.id}`, form);
      } else {
        await api.post('/api/customers', form);
      }
      setShowModal(false);
      setEditing(null);
      fetchCustomers();
    } catch (err) {
      alert('Error saving customer');
    }
  };

  const handleDelete = async (id) => {
    if (userRole !== 'org_admin') {
      alert('Only organization admin can delete customers');
      return;
    }
    if (!window.confirm('Delete customer?')) return;
    await api.delete(`/api/customers/${id}`);
    fetchCustomers();
  };

  const toggleStatus = async (id) => {
    await api.put(`/api/customers/${id}/status`);
    fetchCustomers();
  };

  const handleUpload = async () => {
    if (!file) return alert('Select file first');
    const formData = new FormData();
    formData.append('file', file);
    await api.post('/api/customers/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    alert('Uploaded successfully');
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    fetchCustomers();
  };

  // ----- Bulk Actions -----
  const handleBulkAction = async (action) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (action === 'delete' && !confirm(`Delete ${ids.length} customer(s)?`)) return;

    try {
      await api.post('/api/customers/bulk', { ids, action });
      setSelectedIds(new Set());
      fetchCustomers();
    } catch (err) {
      alert('Bulk action failed');
    }
  };

  // ----- Inline Editing -----
  const startInlineEdit = (id, field) => {
    setEditingCell({ rowId: id, field });
  };

  const saveInlineEdit = async (id) => {
    if (!editingCell || editingCell.rowId !== id) return;
    const input = document.querySelector(`.edit-input[data-field="${editingCell.field}"]`);
    if (!input) return;
    const value = input.value.trim();
    const c = allCustomers.find(c => c.id === id);
    if (!c) return;

    const fieldMap = {
      name: 'name',
      phone: 'phone_number',
      email: 'email',
      profession: 'profession',
    };
    const dbField = fieldMap[editingCell.field] || editingCell.field;

    try {
      await api.put(`/api/customers/${id}`, { [dbField]: value });
      setEditingCell(null);
      fetchCustomers();
    } catch (err) {
      alert('Failed to update');
    }
  };

  const cancelInlineEdit = () => setEditingCell(null);

  // ----- Sorting -----
  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // ----- Selection -----
  const toggleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(new Set(paginatedItems.map(c => c.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const toggleSelectRow = (id) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  // ----- Modal -----
  const openAddModal = () => {
    setEditing(null);
    setForm({
      country_code: '+91',
      phone_number: '',
      name: '',
      email: '',
      address: '',
      pincode: '',
      profession: '',
      notes: '',
    });
    setShowModal(true);
  };

  const openEditModal = (customer) => {
    setEditing(customer);
    setForm(customer);
    setShowModal(true);
  };

  // ----- Render -----
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="text-gray-400 mt-3 text-sm">Loading customers...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* ===== HEADER ===== */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Customers</h1>
            <p className="text-sm text-gray-400">Manage your contacts</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMask(!mask)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={mask ? 'M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21' : 'M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z M15 12a3 3 0 11-6 0 3 3 0 016 0z'} />
            </svg>
            <span>{mask ? 'Mask' : 'Unmask'}</span>
          </button>
          {userRole !== 'viewer' && (
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Add
            </button>
          )}
        </div>
      </div>

      {/* ===== STATS BAR ===== */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex items-center gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-gray-900">{stats.total}</div>
            <div className="text-xs text-gray-400 font-medium">Total</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex items-center gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-gray-900">{stats.active}</div>
            <div className="text-xs text-gray-400 font-medium">Active</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex items-center gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-gray-900">{stats.inactive}</div>
            <div className="text-xs text-gray-400 font-medium">Inactive</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex items-center gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-gray-900">{stats.withEmail}</div>
            <div className="text-xs text-gray-400 font-medium">With Email</div>
          </div>
        </div>
      </div>

      {/* ===== TOOLBAR with Filters ===== */}
      <div className="bg-white rounded-xl border border-gray-100 p-3 mb-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px] relative">
            <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search by name, phone, email, profession…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition bg-gray-50 focus:bg-white"
            />
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <input
            type="text"
            placeholder="Profession filter"
            value={filterProfession}
            onChange={(e) => setFilterProfession(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition bg-gray-50 focus:bg-white w-40"
          />

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 rounded-lg border border-emerald-100">
              <span className="text-sm font-medium text-emerald-700">{selectedIds.size} selected</span>
              <button
                onClick={() => handleBulkAction('activate')}
                className="text-xs px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 transition"
              >
                Activate
              </button>
              <button
                onClick={() => handleBulkAction('deactivate')}
                className="text-xs px-2.5 py-1 rounded bg-amber-500 text-white hover:bg-amber-600 transition"
              >
                Deactivate
              </button>
              {userRole === 'org_admin' && (
                <button
                  onClick={() => handleBulkAction('delete')}
                  className="text-xs px-2.5 py-1 rounded bg-red-600 text-white hover:bg-red-700 transition"
                >
                  Delete
                </button>
              )}
              <button
                onClick={() => setSelectedIds(new Set())}
                className="text-xs px-2 py-1 rounded text-gray-400 hover:text-gray-600 transition"
              >
                ✕
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {userRole !== 'viewer' && (
              <>
                <div className="relative">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={(e) => setFile(e.target.files[0])}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  <button className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                    Upload
                  </button>
                </div>
                {file && (
                  <button
                    onClick={handleUpload}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition"
                  >
                    Upload {file.name}
                  </button>
                )}
              </>
            )}
            <button
              onClick={fetchCustomers}
              className="p-2 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* ===== TABLE ===== */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={paginatedItems.length > 0 && selectedIds.size === paginatedItems.length}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('name')}
                    className="flex items-center gap-1 hover:text-gray-700 transition"
                  >
                    Name
                    <svg className={`w-3 h-3 transition-transform ${sortBy === 'name' ? 'opacity-100' : 'opacity-30'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={sortOrder === 'asc' ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                    </svg>
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('phone_number')}
                    className="flex items-center gap-1 hover:text-gray-700 transition"
                  >
                    Phone
                    <svg className={`w-3 h-3 transition-transform ${sortBy === 'phone_number' ? 'opacity-100' : 'opacity-30'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={sortOrder === 'asc' ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                    </svg>
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('email')}
                    className="flex items-center gap-1 hover:text-gray-700 transition"
                  >
                    Email
                    <svg className={`w-3 h-3 transition-transform ${sortBy === 'email' ? 'opacity-100' : 'opacity-30'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={sortOrder === 'asc' ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                    </svg>
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('profession')}
                    className="flex items-center gap-1 hover:text-gray-700 transition"
                  >
                    Profession
                    <svg className={`w-3 h-3 transition-transform ${sortBy === 'profession' ? 'opacity-100' : 'opacity-30'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={sortOrder === 'asc' ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                    </svg>
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('is_active')}
                    className="flex items-center gap-1 hover:text-gray-700 transition"
                  >
                    Status
                    <svg className={`w-3 h-3 transition-transform ${sortBy === 'is_active' ? 'opacity-100' : 'opacity-30'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={sortOrder === 'asc' ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                    </svg>
                  </button>
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-12 text-center">
                    <svg className="w-12 h-12 mx-auto text-gray-200 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    <p className="text-gray-400 text-sm">No customers found</p>
                    {(search || filterStatus !== 'all' || filterProfession) && (
                      <p className="text-gray-300 text-xs mt-1">Try adjusting your filters or search</p>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((c) => {
                  const isEditing = editingCell && editingCell.rowId === c.id;
                  const isSelected = selectedIds.has(c.id);

                  return (
                    <tr key={c.id} className={`hover:bg-gray-50 transition ${isSelected ? 'bg-emerald-50' : ''}`}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(c.id)}
                          className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3">
                        {isEditing && editingCell.field === 'name' ? (
                          <input
                            type="text"
                            className="edit-input border border-emerald-400 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-emerald-200 outline-none"
                            data-field="name"
                            defaultValue={c.name || ''}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlineEdit(c.id);
                              if (e.key === 'Escape') cancelInlineEdit();
                            }}
                            autoFocus
                          />
                        ) : (
                          <span
                            className="font-medium text-gray-900 cursor-text hover:bg-gray-100 px-1.5 py-0.5 rounded transition"
                            onClick={() => startInlineEdit(c.id, 'name')}
                          >
                            {c.name || '-'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing && editingCell.field === 'phone' ? (
                          <input
                            type="text"
                            className="edit-input border border-emerald-400 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-emerald-200 outline-none"
                            data-field="phone"
                            defaultValue={c.phone_number || ''}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlineEdit(c.id);
                              if (e.key === 'Escape') cancelInlineEdit();
                            }}
                            autoFocus
                          />
                        ) : (
                          <span
                            className="font-medium text-gray-700 cursor-text hover:bg-gray-100 px-1.5 py-0.5 rounded transition"
                            onClick={() => startInlineEdit(c.id, 'phone')}
                          >
                            {c.country_code || '+91'} {maskPhone(c.phone_number)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing && editingCell.field === 'email' ? (
                          <input
                            type="email"
                            className="edit-input border border-emerald-400 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-emerald-200 outline-none"
                            data-field="email"
                            defaultValue={c.email || ''}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlineEdit(c.id);
                              if (e.key === 'Escape') cancelInlineEdit();
                            }}
                            autoFocus
                          />
                        ) : (
                          <span
                            className="text-gray-500 cursor-text hover:bg-gray-100 px-1.5 py-0.5 rounded transition"
                            onClick={() => startInlineEdit(c.id, 'email')}
                          >
                            {maskEmail(c.email) || '-'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing && editingCell.field === 'profession' ? (
                          <input
                            type="text"
                            className="edit-input border border-emerald-400 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-emerald-200 outline-none"
                            data-field="profession"
                            defaultValue={c.profession || ''}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlineEdit(c.id);
                              if (e.key === 'Escape') cancelInlineEdit();
                            }}
                            autoFocus
                          />
                        ) : (
                          <span
                            className="text-gray-600 cursor-text hover:bg-gray-100 px-1.5 py-0.5 rounded transition"
                            onClick={() => startInlineEdit(c.id, 'profession')}
                          >
                            {c.profession || '-'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${c.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${c.is_active ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
                          {c.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => saveInlineEdit(c.id)}
                              className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 transition"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                              </svg>
                            </button>
                            <button
                              onClick={cancelInlineEdit}
                              className="p-1.5 rounded bg-gray-200 text-gray-600 hover:bg-gray-300 transition"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => toggleStatus(c.id)}
                              className="p-1.5 rounded text-amber-600 hover:bg-amber-50 transition"
                              title="Toggle status"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                            </button>
                            {userRole !== 'viewer' && (
                              <button
                                onClick={() => openEditModal(c)}
                                className="p-1.5 rounded text-blue-600 hover:bg-blue-50 transition"
                                title="Edit"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              </button>
                            )}
                            {userRole === 'org_admin' && (
                              <button
                                onClick={() => handleDelete(c.id)}
                                className="p-1.5 rounded text-red-600 hover:bg-red-50 transition"
                                title="Delete"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== PAGINATION ===== */}
      <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
        <div className="text-sm text-gray-500">
          Showing <span className="font-medium text-gray-700">{paginatedItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0}</span> –{' '}
          <span className="font-medium text-gray-700">{Math.min(page * PAGE_SIZE, totalFiltered)}</span> of{' '}
          <span className="font-medium text-gray-700">{totalFiltered}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="px-3 py-1.5 rounded-lg bg-gray-100 text-sm font-semibold text-gray-700 min-w-[40px] text-center">
            {page}
          </span>
          <button
            onClick={() => setPage(p => p + 1)}
            disabled={page * PAGE_SIZE >= totalFiltered}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <div className="flex items-center gap-1 ml-2 text-sm text-gray-500">
            <span>Go to</span>
            <input
              type="number"
              min={1}
              max={totalPages}
              defaultValue={page}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const val = parseInt(e.target.value);
                  if (!isNaN(val) && val >= 1 && val <= totalPages) {
                    setPage(val);
                  }
                }
              }}
              className="w-12 px-1.5 py-1 rounded border border-gray-200 text-center text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
            />
          </div>
        </div>
      </div>

      {/* ===== MODAL ===== */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white z-10 px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                {editing ? 'Edit Customer' : 'Add Customer'}
              </h2>
              <button
                onClick={() => { setShowModal(false); setEditing(null); }}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                    Phone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.phone_number}
                    onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
                    placeholder="9876543210"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
                    placeholder="John Doe"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
                  placeholder="john@example.com"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                    Profession
                  </label>
                  <input
                    type="text"
                    value={form.profession}
                    onChange={(e) => setForm({ ...form, profession: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
                    placeholder="Software Engineer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                    Pincode
                  </label>
                  <input
                    type="text"
                    value={form.pincode}
                    onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
                    placeholder="110001"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                  Address
                </label>
                <textarea
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition resize-none"
                  rows={2}
                  placeholder="123 Main St, City, State"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                  Notes
                </label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition resize-none"
                  rows={2}
                  placeholder="Any additional notes…"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); setEditing(null); }}
                  className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition shadow-sm"
                >
                  <svg className="w-4 h-4 inline mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tailwind animation for modal */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: scale(0.96); }
          to { opacity: 1; transform: scale(1); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.2s ease;
        }
      `}</style>
    </div>
  );
};

export default Customers;