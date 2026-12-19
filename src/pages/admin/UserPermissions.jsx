import React, { useState, useEffect } from 'react';
import {
  getUsers,
  getAllPermissions,
  getUserPermissions,
  updateUserPermissions,
} from '../../services/adminApi';

export default function UserPermissions() {
  const [users, setUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [rolePerms, setRolePerms] = useState([]);       // inherited from role
  const [userPerms, setUserPerms] = useState([]);       // extra overrides
  const [roleId, setRoleId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [permLoading, setPermLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const limit = 20;

  useEffect(() => {
    fetchUsers();
  }, [page, search, roleFilter]);

  useEffect(() => {
    fetchPermissions();
  }, []);

  // Reset to first page when search/filter changes
  useEffect(() => {
    setPage(0);
  }, [search, roleFilter]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await getUsers({
        search,
        role: roleFilter,
        offset: page * limit,
        limit,
      });
      setUsers(res.data.data || []);
      setTotalUsers(res.data.total || 0);
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPermissions = async () => {
    try {
      const res = await getAllPermissions();
      setPermissions(res.data || []);
    } catch (err) {
      console.error('Failed to fetch permissions:', err);
    }
  };

  const fetchUserPerms = async (userId) => {
    if (!userId) return;
    setPermLoading(true);
    try {
      const res = await getUserPermissions(userId);
      const data = res.data || {};

      // Backward compatible with old backend response
      const inherited = data.role_permissions || [];
      const rawOverrides = data.user_permissions || data.permissions || [];

      // Only keep true extra overrides; drop redundant ones already in role
      const extraOverrides = rawOverrides.filter(
        (name) => !inherited.includes(name)
      );

      setRolePerms(inherited);
      setUserPerms(extraOverrides);
      setRoleId(data.role_id || null);
    } catch (err) {
      console.error('Failed to fetch user permissions:', err);
      setRolePerms([]);
      setUserPerms([]);
      setRoleId(null);
    } finally {
      setPermLoading(false);
    }
  };

  const handleSelectUser = (user) => {
    setSelectedUser(user);
    setRolePerms([]);
    setUserPerms([]);
    setRoleId(null);
    fetchUserPerms(user.id);
  };

  const togglePermission = (permName) => {
    // Role defaults are inherited and locked; only extra overrides can be toggled
    if (rolePerms.includes(permName)) return;

    setUserPerms((prev) =>
      prev.includes(permName)
        ? prev.filter((p) => p !== permName)
        : [...prev, permName]
    );
  };

  const savePermissions = async () => {
    if (!selectedUser) return;
    setSaving(true);
    try {
      // Ensure we never save a role permission as a redundant override
      const extraOnly = userPerms.filter(
        (name) => !rolePerms.includes(name)
      );
      await updateUserPermissions(selectedUser.id, extraOnly);
      setUserPerms(extraOnly);
      alert('User permissions saved successfully');
    } catch (err) {
      console.error('Failed to save permissions:', err);
      alert('Failed to save permissions');
    } finally {
      setSaving(false);
    }
  };

  if (loading && users.length === 0) {
    return <div className="p-8 text-center">Loading users...</div>;
  }

  const effectiveCount = new Set([...rolePerms, ...userPerms]).size;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">
        User Permissions (Overrides)
      </h1>
      <p className="text-sm text-gray-600 mb-6">
        Role-based permissions from the <strong>Permission Matrix</strong> are
        inherited automatically. Extra permissions selected here are{' '}
        <strong>added</strong> to the user's role-based permissions.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left: User list */}
        <div className="md:col-span-1 border rounded-lg p-4">
          <div className="mb-3">
            <input
              type="text"
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full p-2 border rounded"
            />
          </div>
          <div className="mb-3">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full p-2 border rounded"
            >
              <option value="">All roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="partner">Partner</option>
              <option value="org_admin">Organization Admin</option>
              <option value="agent">Agent</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {users.map((user) => (
              <div
                key={user.id}
                onClick={() => handleSelectUser(user)}
                className={`p-2 rounded cursor-pointer ${
                  selectedUser?.id === user.id
                    ? 'bg-indigo-100 border border-indigo-300'
                    : 'hover:bg-gray-100'
                }`}
              >
                <div className="font-medium">
                  {user.full_name || user.email}
                </div>
                <div className="text-xs text-gray-500">
                  {user.role} • {user.organization_name || 'No org'}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 flex justify-between">
            <button
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
              className="text-sm text-indigo-600 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm">
              Page {page + 1} of{' '}
              {Math.max(1, Math.ceil(totalUsers / limit))}
            </span>
            <button
              disabled={(page + 1) * limit >= totalUsers}
              onClick={() => setPage((p) => p + 1)}
              className="text-sm text-indigo-600 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>

        {/* Right: Permission matrix for selected user */}
        <div className="md:col-span-2 border rounded-lg p-4">
          {!selectedUser ? (
            <div className="text-center text-gray-500">
              Select a user from the left
            </div>
          ) : (
            <>
              <div className="mb-4">
                <h2 className="text-xl font-semibold">
                  {selectedUser.full_name || selectedUser.email}
                </h2>
                <p className="text-sm text-gray-500">
                  Role:{' '}
                  <span className="font-medium">{selectedUser.role}</span>
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Inherited from role: <strong>{rolePerms.length}</strong> •
                  Extra overrides:{' '}
                  <strong>{userPerms.length}</strong> • Effective total:{' '}
                  <strong>{effectiveCount}</strong>
                </p>
              </div>

              {permLoading ? (
                <div className="p-4 text-center text-gray-500">
                  Loading permissions...
                </div>
              ) : (
                <>
                  <div className="max-h-96 overflow-y-auto border rounded p-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {permissions.map((perm) => {
                        const isRoleDefault = rolePerms.includes(perm.name);
                        const isOverride = userPerms.includes(perm.name);

                        return (
                          <label
                            key={perm.id}
                            className={`flex items-center space-x-2 p-1 rounded ${
                              isRoleDefault ? 'bg-gray-50' : ''
                            }`}
                            title={
                              isRoleDefault
                                ? 'Inherited from role permissions'
                                : 'Extra permission override'
                            }
                          >
                            <input
                              type="checkbox"
                              checked={isRoleDefault || isOverride}
                              disabled={isRoleDefault}
                              onChange={() => togglePermission(perm.name)}
                              className="rounded border-gray-300"
                            />
                            <span className="text-sm flex-1">
                              {perm.name}
                            </span>
                            {isRoleDefault && (
                              <span className="text-[10px] uppercase tracking-wide text-gray-400">
                                Role default
                              </span>
                            )}
                            {isOverride && !isRoleDefault && (
                              <span className="text-[10px] uppercase tracking-wide text-indigo-500">
                                Override
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    onClick={savePermissions}
                    disabled={saving}
                    className="mt-4 w-full bg-indigo-600 text-white py-2 rounded hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save User Permissions'}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}