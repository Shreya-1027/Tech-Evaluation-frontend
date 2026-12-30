import { DirectoryMaster } from './DirectoryMaster';
import { API_CONFIG, adminApi, employeeTypeApi, evaluatorsApi } from '../../../services/apiClient';
import React, { useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../../components/ClientName';
import { TablePaginationFooter } from '../../../components/TablePaginationFooter';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';
import { ShiftMasterTab } from './ShiftMasterTab';
import { useShiftMasterStore, workingShiftToMasterRecord } from '../../../services/shiftMasterStorage';
import {
  EmployeePayModel,
  EmployeeTypeMasterRecord,
  useEmployeeTypeStore,
} from '../../../services/employeeTypeStorage';
import {
  ClientOrg,
  EvaluationRoundMaster,
  MarketBillingConfig,
  MarketType,
  SkillCategory,
  SkillMasterItem,
} from '../../../types';
import { useTablePagination } from '../../../hooks/useTablePagination';

type MasterCatalog = 'teams' | 'zones' | 'clients' | 'skills' | 'rounds' | 'markets' | 'shifts' | 'employee-types';

const SKILL_CATEGORIES: SkillCategory[] = [
  'Backend',
  'Frontend',
  'Cloud & DevOps',
  'Data & AI',
  'Security & QA',
  'Architecture',
];

export const MastersTab: React.FC = () => {
  const {
    teams, zones,
    clients,
    skillsMaster,
    roundsMaster,
    addClient,
    updateClient,
    deleteClient,
    addSkillMaster,
    updateSkillMaster,
    deleteSkillMaster,
    addRoundMaster,
    updateRoundMaster,
    deleteRoundMaster,
  } = useAppState();
  const { showToast } = useToast();

  const [catalog, setCatalog] = useState<MasterCatalog>('teams');
  const [masterOpen, setMasterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [shifts, setShifts] = useShiftMasterStore();
  useEffect(() => {
    if (catalog !== 'shifts') return;
    let stale = false;
    const invalidate = () => { stale = true; };
    window.addEventListener('sylvaeval-shifts-updated', invalidate);
    evaluatorsApi.listShifts({ includeInactive: true }).then(({ shifts: records }) => {
      if (!stale) setShifts(records.map(workingShiftToMasterRecord));
    }).catch(() => {
      if (!stale) showToast('Could not refresh shifts. Showing the last saved list.', 'error');
    });
    return () => {
      invalidate();
      window.removeEventListener('sylvaeval-shifts-updated', invalidate);
    };
  }, [catalog, setShifts, showToast]);
  const [employeeTypes, setEmployeeTypes] = useEmployeeTypeStore();
  useEffect(() => {
    if (API_CONFIG.mock) return;
    let cancelled = false;
    employeeTypeApi.list(true).then(({ employeeTypes: rows }) => {
      if (!cancelled) setEmployeeTypes(rows);
    }).catch(() => {
      if (!cancelled) showToast('Could not load employee types from server.', 'error');
    });
    return () => { cancelled = true; };
  }, []);


  // Client Modal state
  const [clientModal, setClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientOrg | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientMarket, setClientMarket] = useState<MarketType>('Domestic');
  const [clientIndustry, setClientIndustry] = useState('');

  // Skill Modal state
  const [skillModal, setSkillModal] = useState(false);
  const [editingSkill, setEditingSkill] = useState<SkillMasterItem | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillCat, setSkillCat] = useState<SkillCategory>('Backend');
  const [skillLevels, setSkillLevels] = useState('Mid, Senior, Staff');

  // Round Modal state
  const [roundModal, setRoundModal] = useState(false);
  const [editingRound, setEditingRound] = useState<EvaluationRoundMaster | null>(null);
  const [roundName, setRoundName] = useState('');
  const [roundCode, setRoundCode] = useState('');
  const [roundDuration, setRoundDuration] = useState(60);
  const [roundPassing, setRoundPassing] = useState(3.8);
  const [wTech, setWTech] = useState(30);
  const [wProb, setWProb] = useState(25);
  const [wComm, setWComm] = useState(15);
  const [wExp, setWExp] = useState(15);
  const [wKnow, setWKnow] = useState(15);

  // Market Edit Modal state
  const [marketConfigs, setMarketConfigs] = useState<MarketBillingConfig[]>([]);
  const [marketStatus, setMarketStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    label: string;
    description?: string;
    remove: () => void | Promise<void>;
  } | null>(null);

  useEffect(() => {
    if (marketStatus !== 'loading') return;
    let active = true;
    adminApi.marketConfigs().then(({ configs }) => {
      if (!active) return;
      setMarketConfigs(configs);
      setMarketStatus('ready');
    }).catch(() => {
      if (active) setMarketStatus('error');
    });
    return () => { active = false; };
  }, [marketStatus]);

  const confirmDelete = async () => {
    if (!pendingDelete || busy) return;
    setBusy(true);
    try {
      await pendingDelete.remove();
      setPendingDelete(null);
      showToast('Deleted ' + pendingDelete.label, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to delete the record.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const [marketModal, setMarketModal] = useState<MarketBillingConfig | null>(null);
  const [mktStdRate, setMktStdRate] = useState(0);
  const [mktSnrRate, setMktSnrRate] = useState(0);
  const [mktSla, setMktSla] = useState(24);
  const [mktCycleDay, setMktCycleDay] = useState(28);
  const [mktTz, setMktTz] = useState('Asia/Kolkata');

  const [employeeTypeModal, setEmployeeTypeModal] = useState(false);
  const [editingEmployeeType, setEditingEmployeeType] = useState<EmployeeTypeMasterRecord | null>(null);
  const [employeeTypeName, setEmployeeTypeName] = useState('');
  const [employeeTypePayModel, setEmployeeTypePayModel] = useState<EmployeePayModel>('Fixed');
  const [employeeTypeRate, setEmployeeTypeRate] = useState<string>('0');
  const [employeeTypeCurrency, setEmployeeTypeCurrency] = useState<string>('INR');
  const [employeeTypeActive, setEmployeeTypeActive] = useState(true);

  const q = search.trim().toLowerCase();


  const filteredClients = useMemo(
    () =>
      clients.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.industry.toLowerCase().includes(q) ||
          c.market.toLowerCase().includes(q)
      ),
    [clients, q]
  );

  const filteredSkills = useMemo(
    () =>
      skillsMaster.filter(
        (s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
      ),
    [skillsMaster, q]
  );

  const filteredRounds = useMemo(
    () =>
      roundsMaster.filter(
        (r) => !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
      ),
    [roundsMaster, q]
  );

  const filteredEmployeeTypes = useMemo(
    () => employeeTypes.filter((type) => !q || type.name.toLowerCase().includes(q)),
    [employeeTypes, q]
  );

  const clientsPagination = useTablePagination(filteredClients);
  const skillsPagination = useTablePagination(filteredSkills);
  const roundsPagination = useTablePagination(filteredRounds);
  const employeeTypesPagination = useTablePagination(filteredEmployeeTypes);
  const marketsPagination = useTablePagination(marketConfigs);

  useEffect(() => {
    clientsPagination.resetPage();
    skillsPagination.resetPage();
    roundsPagination.resetPage();
    employeeTypesPagination.resetPage();
    marketsPagination.resetPage();
  }, [catalog, q, clientsPagination.resetPage, skillsPagination.resetPage, roundsPagination.resetPage,
    employeeTypesPagination.resetPage, marketsPagination.resetPage]);

  const openAddCurrent = () => {
    if (catalog === 'teams' || catalog === 'zones') {
      setMasterOpen(true);
    } else if (catalog === 'clients') {
      setEditingClient(null);
      setClientName('');
      setClientMarket('Domestic');
      setClientIndustry('');
      setClientModal(true);
    } else if (catalog === 'skills') {
      setEditingSkill(null);
      setSkillName('');
      setSkillCat('Backend');
      setSkillLevels('Mid, Senior, Staff');
      setSkillModal(true);
    } else if (catalog === 'rounds') {
      setEditingRound(null);
      setRoundName('');
      setRoundCode('');
      setRoundDuration(60);
      setRoundPassing(3.8);
      setWTech(30);
      setWProb(25);
      setWComm(15);
      setWExp(15);
      setWKnow(15);
      setRoundModal(true);
    } else if (catalog === 'employee-types') {
      setEditingEmployeeType(null);
      setEmployeeTypeName('');
      setEmployeeTypePayModel('Fixed');
      setEmployeeTypeRate('0');
      setEmployeeTypeCurrency('INR');
      setEmployeeTypeActive(true);
      setEmployeeTypeModal(true);
    }
  };


  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingClient) {
      updateClient(editingClient.id, {
        name: clientName.trim(),
        market: clientMarket,
        industry: clientIndustry.trim(),
      });
      showToast(`Updated client "${clientName.trim()}"`, 'success');
    } else {
      addClient({
        name: clientName.trim(),
        market: clientMarket,
        industry: clientIndustry.trim(),
        accountManager: '',
        activeRoles: 0,
      });
      showToast(`Added client "${clientName.trim()}"`, 'success');
    }
    setClientModal(false);
  };

  const handleSaveSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const levels = skillLevels.split(',').map((s) => s.trim()).filter(Boolean);
    if (editingSkill) {
      updateSkillMaster(editingSkill.id, {
        name: skillName.trim(),
        category: skillCat,
        proficiencyLevels: levels.length ? levels : ['Senior'],
      });
      showToast(`Updated skill "${skillName.trim()}"`, 'success');
    } else {
      addSkillMaster({
        name: skillName.trim(),
        category: skillCat,
        proficiencyLevels: levels.length ? levels : ['Mid', 'Senior'],
        active: true,
      });
      showToast(`Added skill "${skillName.trim()}"`, 'success');
    }
    setSkillModal(false);
  };

  const weightTotal = wTech + wProb + wComm + wExp + wKnow;

  const handleSaveRound = (e: React.FormEvent) => {
    e.preventDefault();
    if (weightTotal !== 100) {
      showToast('Rubric weights must sum to exactly 100%', 'error');
      return;
    }
    const payload = {
      name: roundName.trim(),
      code: roundCode.trim().toUpperCase(),
      defaultDurationMins: roundDuration,
      passingScore: roundPassing,
      rubricWeights: {
        technicalSkills: wTech,
        problemSolving: wProb,
        communication: wComm,
        relevantExperience: wExp,
        technicalKnowledge: wKnow,
      },
      active: editingRound ? editingRound.active : true,
    };
    if (editingRound) {
      updateRoundMaster(editingRound.id, payload);
      showToast(`Updated round "${roundName.trim()}"`, 'success');
    } else {
      addRoundMaster(payload);
      showToast(`Added evaluation round "${roundName.trim()}"`, 'success');
    }
    setRoundModal(false);
  };

  const openMarketEdit = (m: MarketBillingConfig) => {
    setMarketModal(m);
    setMktStdRate(m.standardRate);
    setMktSnrRate(m.seniorRate);
    setMktSla(m.slaHours);
    setMktCycleDay(m.billingCycleDay);
    setMktTz(m.defaultTimezone);
  };

  const handleSaveMarket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marketModal || busy) return;
    setBusy(true);
    try {
      const { config } = await adminApi.updateMarketConfig(marketModal.id, {
        standardRate: mktStdRate,
        seniorRate: mktSnrRate,
        slaHours: mktSla,
        billingCycleDay: mktCycleDay,
        defaultTimezone: mktTz,
      });
      setMarketConfigs(previous => previous.map(item => item.id === config.id ? config : item));
      showToast(`Updated ${config.market} market rates & SLA`, 'success');
      setMarketModal(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to update the market.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmployeeType = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = employeeTypeName.trim();
    if (!name) {
      showToast('Employee type name is required', 'error');
      return;
    }
    const rateNum = Number(employeeTypeRate);
    if (!Number.isFinite(rateNum) || rateNum < 0) {
      showToast('Pay rate must be 0 or greater', 'error');
      return;
    }
    if (employeeTypes.some((type) => type.name.toLowerCase() === name.toLowerCase() && type.id !== editingEmployeeType?.id)) {
      showToast('Employee type already exists', 'error');
      return;
    }
    if (editingEmployeeType?.active && !employeeTypeActive && employeeTypes.filter((type) => type.active).length <= 1) {
      showToast('At least one employee type must remain active', 'error');
      return;
    }
    const payload = {
      name,
      payModel: employeeTypePayModel,
      defaultRate: rateNum,
      currency: employeeTypeCurrency || 'INR',
      active: employeeTypeActive,
    };
    if (!API_CONFIG.mock) {
      try {
        if (editingEmployeeType) {
          const { employeeType } = await employeeTypeApi.update(editingEmployeeType.id, payload);
          setEmployeeTypes((previous) => previous.map((t) => (t.id === editingEmployeeType.id ? employeeType : t)));
          showToast(`Updated employee type "${name}"`, 'success');
        } else {
          const { employeeType } = await employeeTypeApi.create(payload);
          setEmployeeTypes((previous) => [...previous, employeeType]);
          showToast(`Added employee type "${name}"`, 'success');
        }
        setEmployeeTypeModal(false);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to save employee type', 'error');
      }
      return;
    }
    if (editingEmployeeType) {
      setEmployeeTypes((previous) => previous.map((type) =>
        type.id === editingEmployeeType.id
          ? { ...type, ...payload }
          : type
      ));
      showToast(`Updated employee type "${name}"`, 'success');
    } else {
      setEmployeeTypes((previous) => [
        ...previous,
        { id: `EMP-TYPE-${Date.now()}`, ...payload },
      ]);
      showToast(`Added employee type "${name}"`, 'success');
    }
    setEmployeeTypeModal(false);
  };

  const updateEmployeeTypeStatus = async (type: EmployeeTypeMasterRecord) => {
    if (type.active && employeeTypes.filter((item) => item.active).length <= 1) {
      showToast('At least one employee type must remain active', 'error');
      return;
    }
    if (!API_CONFIG.mock) {
      try {
        const { employeeType } = await employeeTypeApi.update(type.id, {
          name: type.name,
          payModel: type.payModel,
          defaultRate: type.defaultRate,
          currency: type.currency,
          active: !type.active,
        });
        setEmployeeTypes((previous) => previous.map((item) => (item.id === type.id ? employeeType : item)));
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update employee type', 'error');
      }
      return;
    }
    setEmployeeTypes((previous) => previous.map((item) =>
      item.id === type.id ? { ...item, active: !item.active } : item
    ));
  };

  const catalogOptions: { id: MasterCatalog; label: string; count: number }[] = [
    { id: 'teams', label: 'Teams', count: teams.length },
    { id: 'zones', label: 'Time Zones', count: zones.length },
    { id: 'clients', label: 'Clients', count: clients.length },
    { id: 'rounds', label: 'Rounds & Rubrics', count: roundsMaster.length },
    { id: 'markets', label: 'Markets', count: marketConfigs.length },
    { id: 'shifts', label: 'Shift Master', count: shifts.length },
    { id: 'employee-types', label: 'Employee Types', count: employeeTypes.length },
  ];

  return (
    <Paper
      sx={{
        p: { xs: 1.5, sm: 2 },
        border: '1px solid var(--color-border)',
        borderRadius: '10px',
        background: 'var(--color-bg-card-gloss)',
      }}
    >
      {/* Catalog Selector Strip */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 0.75,
          p: 0.5,
          mb: 2,
          borderRadius: '8px',
          border: '1px solid var(--color-border)',
          backgroundColor: 'var(--color-bg-subtle)',
        }}
      >
        {catalogOptions.map((opt) => {
          const active = catalog === opt.id;
          return (
            <Button
              key={opt.id}
              aria-pressed={active}
              size="small"
              onClick={() => {
                setCatalog(opt.id);
                setSearch('');
              }}
              sx={{
                flex: '1 0 auto',
                px: 1.25,
                py: 0.55,
                borderRadius: '6px',
                whiteSpace: 'nowrap',
                fontWeight: active ? 700 : 500,
                color: active ? '#FFFFFF' : 'var(--color-text-primary)',
                background: active ? 'var(--color-primary-gloss)' : 'transparent',
                '&:hover': {
                  background: active ? 'var(--color-primary-gloss)' : 'var(--color-bg-hover)',
                },
              }}
            >
              {opt.label} ({opt.count})
            </Button>
          );
        })}
      </Box>


      {/* Header */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
        <Typography component="h2" variant="h6" sx={{ fontWeight: 700 }}>
          {catalogOptions.find(option => option.id === catalog)?.label}
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, maxWidth: '100%' }}>
          {catalog !== 'markets' && catalog !== 'shifts' && (
            <>
              <TextField
                size="small"
                placeholder="Filter master records..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ minWidth: 0, flex: '1 1 200px' }}
              />
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={openAddCurrent}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                {catalog === 'teams' ? 'Add Team'
                  : catalog === 'zones' ? 'Add Time Zone'
                  : catalog === 'clients'
                  ? 'Add Client'
                  : catalog === 'skills'
                  ? 'Add Skill'
                  : catalog === 'employee-types'
                  ? 'Add Employee Type'
                  : 'Add Round'}
              </Button>
            </>
          )}
        </Box>
      </Box>

      {(catalog === 'teams' || catalog === 'zones') && (
        <DirectoryMaster key={catalog} zone={catalog === 'zones'} query={q}
          open={masterOpen} setOpen={setMasterOpen} confirmDelete={setPendingDelete} />
      )}
      {/* 2. Clients & Markets */}
      {catalog === 'clients' && (
        <>
        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Client ID</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client Organization</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Market</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Industry</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {clientsPagination.pagedRows.map((c) => (
                <TableRow key={c.id} hover>
                  <TableCell className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {c.id}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}><ClientName name={c.name} /></TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{c.market}</TableCell>
                  <TableCell>{c.industry}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit Client">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingClient(c);
                          setClientName(c.name);
                          setClientMarket(c.market);
                          setClientIndustry(c.industry);
                          setClientModal(true);
                        }}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete Client">
                      <IconButton
                        size="small"
                        sx={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          setPendingDelete({ label: 'client ' + c.name, remove: () => deleteClient(c.id) });
                        }}
                      >
                        <DeleteOutlineOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={filteredClients.length}
          page={clientsPagination.page}
          rowsPerPage={clientsPagination.rowsPerPage}
          onPageChange={clientsPagination.setPage}
          onRowsPerPageChange={clientsPagination.handleRowsPerPageChange}
        />
        </>
      )}

      {/* 3. Skills & Tech Stacks Master */}
      {catalog === 'skills' && (
        <>
        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>ID</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Skill / Technology</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Proficiency Tiers</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>Active</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {skillsPagination.pagedRows.map((s) => (
                <TableRow key={s.id} hover>
                  <TableCell className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {s.id}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{s.name}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{s.category}</TableCell>
                  <TableCell>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                      {s.proficiencyLevels.join(' · ')}
                    </Typography>
                  </TableCell>
                  <TableCell align="center">
                    <Switch
                      size="small"
                      checked={s.active}
                      onChange={() => {
                        updateSkillMaster(s.id, { active: !s.active });
                        showToast(`${s.name} ${!s.active ? 'enabled' : 'disabled'}`, 'info');
                      }}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit Skill">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingSkill(s);
                          setSkillName(s.name);
                          setSkillCat(s.category);
                          setSkillLevels(s.proficiencyLevels.join(', '));
                          setSkillModal(true);
                        }}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete Skill">
                      <IconButton
                        size="small"
                        sx={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          setPendingDelete({ label: 'skill ' + s.name, remove: () => deleteSkillMaster(s.id) });
                        }}
                      >
                        <DeleteOutlineOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={filteredSkills.length}
          page={skillsPagination.page}
          rowsPerPage={skillsPagination.rowsPerPage}
          onPageChange={skillsPagination.setPage}
          onRowsPerPageChange={skillsPagination.handleRowsPerPageChange}
        />
        </>
      )}

      {/* 4. Evaluation Rounds & Rubrics Master */}
      {catalog === 'rounds' && (
        <>
        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Code</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Round Name</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Duration</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Pass Threshold</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>5-Dimension Rubric Weights</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>Active</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {roundsPagination.pagedRows.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {r.code}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{r.name}</TableCell>
                  <TableCell align="center" className="tabular-nums">
                    {r.defaultDurationMins}m
                  </TableCell>
                  <TableCell align="center" className="tabular-nums" sx={{ fontWeight: 700 }}>
                    {r.passingScore.toFixed(1)} / 5.0
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" className="tabular-nums" sx={{ color: 'var(--color-text-secondary)' }}>
                      Tech {r.rubricWeights.technicalSkills}% · Problem {r.rubricWeights.problemSolving}% · Comm{' '}
                      {r.rubricWeights.communication}% · Exp {r.rubricWeights.relevantExperience}% · Domain{' '}
                      {r.rubricWeights.technicalKnowledge}%
                    </Typography>
                  </TableCell>
                  <TableCell align="center">
                    <Switch
                      size="small"
                      checked={r.active}
                      onChange={() => {
                        updateRoundMaster(r.id, { active: !r.active });
                        showToast(`${r.name} ${!r.active ? 'enabled' : 'disabled'}`, 'info');
                      }}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit Round">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingRound(r);
                          setRoundName(r.name);
                          setRoundCode(r.code);
                          setRoundDuration(r.defaultDurationMins);
                          setRoundPassing(r.passingScore);
                          setWTech(r.rubricWeights.technicalSkills);
                          setWProb(r.rubricWeights.problemSolving);
                          setWComm(r.rubricWeights.communication);
                          setWExp(r.rubricWeights.relevantExperience);
                          setWKnow(r.rubricWeights.technicalKnowledge);
                          setRoundModal(true);
                        }}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete Round">
                      <IconButton
                        size="small"
                        sx={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          setPendingDelete({ label: 'round ' + r.name, remove: () => deleteRoundMaster(r.id) });
                        }}
                      >
                        <DeleteOutlineOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={filteredRounds.length}
          page={roundsPagination.page}
          rowsPerPage={roundsPagination.rowsPerPage}
          onPageChange={roundsPagination.setPage}
          onRowsPerPageChange={roundsPagination.handleRowsPerPageChange}
        />
        </>
      )}

      {catalog === 'employee-types' && (
        <>
        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Employee Type</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Pay Model</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Default Pay Rate</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>Active</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {employeeTypesPagination.pagedRows.map((type) => (
                <TableRow key={type.id} hover>
                  <TableCell sx={{ fontWeight: 700 }}>{type.name}</TableCell>
                  <TableCell>{type.payModel}</TableCell>
                  <TableCell align="right" className="font-mono-tabular">
                    {type.currency} {Number(type.defaultRate || 0).toLocaleString()}
                    {type.payModel === 'Per Completed Interview' ? ' / interview' : ' (fixed)'}
                  </TableCell>
                  <TableCell align="center">
                    <Switch
                      size="small"
                      checked={type.active}
                      onChange={() => void updateEmployeeTypeStatus(type)}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit Employee Type">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingEmployeeType(type);
                          setEmployeeTypeName(type.name);
                          setEmployeeTypePayModel(type.payModel);
                          setEmployeeTypeRate(String(type.defaultRate ?? 0));
                          setEmployeeTypeCurrency(type.currency || 'INR');
                          setEmployeeTypeActive(type.active);
                          setEmployeeTypeModal(true);
                        }}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete Employee Type">
                      <IconButton
                        size="small"
                        sx={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          if (type.active && employeeTypes.filter((item) => item.active).length <= 1) {
                            showToast('At least one employee type must remain active', 'error');
                            return;
                          }
                          setPendingDelete({
                            label: 'employee type ' + type.name,
                            remove: async () => {
                              if (!API_CONFIG.mock) {
                                await employeeTypeApi.remove(type.id);
                              }
                              setEmployeeTypes(previous => previous.filter(item => item.id !== type.id));
                            },
                          });
                        }}
                      >
                        <DeleteOutlineOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
              {filteredEmployeeTypes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                    No employee types found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={filteredEmployeeTypes.length}
          page={employeeTypesPagination.page}
          rowsPerPage={employeeTypesPagination.rowsPerPage}
          onPageChange={employeeTypesPagination.setPage}
          onRowsPerPageChange={employeeTypesPagination.handleRowsPerPageChange}
        />
        </>
      )}

      {/* Market Rates, Currencies & SLA Master */}
      {catalog === 'markets' && (
        <>
        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Market</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Currency</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Default Timezone</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Standard Rate</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Senior Rate</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>SLA Target</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Billing Cutoff</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!marketConfigs.length && (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 3 }}>
                    {marketStatus === 'loading' ? 'Loading markets...' : marketStatus === 'error'
                      ? <>Unable to load markets. <Button onClick={() => setMarketStatus('loading')}>Retry</Button></>
                      : 'No market configurations remaining.'}
                  </TableCell>
                </TableRow>
              )}
              {marketsPagination.pagedRows.map((m) => (
                <TableRow key={m.id} hover>
                  <TableCell sx={{ fontWeight: 700 }}>{m.market}</TableCell>
                  <TableCell className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {m.currency}
                  </TableCell>
                  <TableCell>{m.defaultTimezone}</TableCell>
                  <TableCell align="right" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                    {m.currency} {m.standardRate.toLocaleString()}
                  </TableCell>
                  <TableCell align="right" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                    {m.currency} {m.seniorRate.toLocaleString()}
                  </TableCell>
                  <TableCell align="center" className="tabular-nums">
                    {m.slaHours} hrs
                  </TableCell>
                  <TableCell align="center" className="tabular-nums">
                    Day {m.billingCycleDay}
                  </TableCell>
                  <TableCell align="right">
                    <Button size="small" variant="outlined" disabled={busy} onClick={() => openMarketEdit(m)}>
                      Configure
                    </Button>
                    <Tooltip title="Delete market configuration">
                      <IconButton size="small" color="error" sx={{ ml: 1 }} aria-label={'Delete ' + m.market + ' market configuration'}
                        onClick={() => setPendingDelete({
                          label: m.market + ' market configuration',
                          description: 'This removes the rates, timezone, SLA and billing cutoff for this market. Existing clients, candidates and billing records will stay unchanged.',
                          remove: async () => {
                            await adminApi.deleteMarketConfig(m.id);
                            setMarketConfigs(previous => previous.filter(item => item.id !== m.id));
                          },
                        })}>
                        <DeleteOutlineOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={marketConfigs.length}
          page={marketsPagination.page}
          rowsPerPage={marketsPagination.rowsPerPage}
          onPageChange={marketsPagination.setPage}
          onRowsPerPageChange={marketsPagination.handleRowsPerPageChange}
        />
        </>
      )}


      {/* Client Dialog */}
      <Dialog open={clientModal} onClose={() => setClientModal(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveClient}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editingClient ? 'Edit Client' : 'Add Client Organization'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField label="Client Name" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
            <TextField select label="Market" value={clientMarket} onChange={(e) => setClientMarket(e.target.value as MarketType)}>
              <MenuItem value="Domestic">Domestic</MenuItem>
              <MenuItem value="US">US</MenuItem>
              <MenuItem value="UK">UK</MenuItem>
            </TextField>
            <TextField label="Industry" value={clientIndustry} onChange={(e) => setClientIndustry(e.target.value)} required />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setClientModal(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save</Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Skill Dialog */}
      <Dialog open={skillModal} onClose={() => setSkillModal(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveSkill}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editingSkill ? 'Edit Skill Master' : 'Add Skill Master'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField label="Skill / Stack Name" value={skillName} onChange={(e) => setSkillName(e.target.value)} required />
            <TextField select label="Category" value={skillCat} onChange={(e) => setSkillCat(e.target.value as SkillCategory)}>
              {SKILL_CATEGORIES.map((c) => (
                <MenuItem key={c} value={c}>{c}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Proficiency Levels (comma-separated)"
              value={skillLevels}
              onChange={(e) => setSkillLevels(e.target.value)}
              required
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setSkillModal(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save</Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Round & Rubric Dialog */}
      <Dialog open={roundModal} onClose={() => setRoundModal(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveRound}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingRound ? `Edit Round — ${editingRound.name}` : 'Add Evaluation Round & Rubric'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField label="Round Name" value={roundName} onChange={(e) => setRoundName(e.target.value)} required />
              <TextField label="Code" value={roundCode} onChange={(e) => setRoundCode(e.target.value)} required />
              <TextField
                label="Default Duration (mins)"
                type="number"
                value={roundDuration}
                onChange={(e) => setRoundDuration(Number(e.target.value))}
                required
              />
              <TextField
                label="Passing Score (out of 5.0)"
                type="number"
                slotProps={{ htmlInput: { step: 0.1, min: 1, max: 5 } }}
                value={roundPassing}
                onChange={(e) => setRoundPassing(Number(e.target.value))}
                required
              />
            </Box>
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                color: weightTotal === 100 ? 'var(--color-success)' : 'var(--color-error)',
              }}
            >
              5-Dimension Rubric Weights (Total: {weightTotal}% — must equal 100%)
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' }, gap: 1.5 }}>
              <TextField label="Technical Skills %" type="number" value={wTech} onChange={(e) => setWTech(Number(e.target.value))} />
              <TextField label="Problem Solving %" type="number" value={wProb} onChange={(e) => setWProb(Number(e.target.value))} />
              <TextField label="Communication %" type="number" value={wComm} onChange={(e) => setWComm(Number(e.target.value))} />
              <TextField label="Relevant Exp %" type="number" value={wExp} onChange={(e) => setWExp(Number(e.target.value))} />
              <TextField label="Tech Knowledge %" type="number" value={wKnow} onChange={(e) => setWKnow(Number(e.target.value))} />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setRoundModal(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={weightTotal !== 100}>Save Round</Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Market Config Dialog */}
      <Dialog open={Boolean(pendingDelete)} onClose={() => !busy && setPendingDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete {pendingDelete?.label}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">{pendingDelete?.description} This action cannot be undone.</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button disabled={busy} onClick={() => setPendingDelete(null)}>Cancel</Button>
          <Button disabled={busy} color="error" variant="contained" onClick={confirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(marketModal)} onClose={() => !busy && setMarketModal(null)} maxWidth="xs" fullWidth>
        {marketModal && (
          <form onSubmit={handleSaveMarket}>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Configure {marketModal.market} Market ({marketModal.currency})
            </DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
              <TextField
                label={`Standard Freelancer Rate (${marketModal.currency})`}
                type="number"
                value={mktStdRate}
                onChange={(e) => setMktStdRate(Number(e.target.value))}
                required
              />
              <TextField
                label={`Senior/Principal Rate (${marketModal.currency})`}
                type="number"
                value={mktSnrRate}
                onChange={(e) => setMktSnrRate(Number(e.target.value))}
                required
              />
              <TextField
                select
                label="Default Market Timezone"
                value={mktTz}
                onChange={(e) => setMktTz(e.target.value)}
              >
                {mktTz && !zones.some(z => z.iana === mktTz) && <MenuItem value={mktTz}>{mktTz}</MenuItem>}
                {zones.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
                ))}
              </TextField>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                <TextField
                  label="Turnaround SLA (hrs)"
                  type="number"
                  value={mktSla}
                  onChange={(e) => setMktSla(Number(e.target.value))}
                  required
                />
                <TextField
                  label="Billing Cutoff Day"
                  type="number"
                  slotProps={{ htmlInput: { min: 1, max: 31 } }}
                  value={mktCycleDay}
                  onChange={(e) => setMktCycleDay(Number(e.target.value))}
                  required
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button disabled={busy} onClick={() => setMarketModal(null)}>Cancel</Button>
              <Button disabled={busy} type="submit" variant="contained" startIcon={<SaveOutlinedIcon fontSize="small" />}>
                Update Market
              </Button>
            </DialogActions>
          </form>
        )}
      </Dialog>
      <Dialog open={employeeTypeModal} onClose={() => setEmployeeTypeModal(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveEmployeeType}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingEmployeeType ? 'Edit Employee Type' : 'Add Employee Type'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              label="Employee Type"
              value={employeeTypeName}
              onChange={(e) => setEmployeeTypeName(e.target.value)}
              required
              autoFocus
            />
            <TextField
              select
              label="Pay Model"
              value={employeeTypePayModel}
              onChange={(e) => setEmployeeTypePayModel(e.target.value as EmployeePayModel)}
            >
              <MenuItem value="Per Completed Interview">Per Completed Interview (Freelancer)</MenuItem>
              <MenuItem value="Fixed">Fixed Payrate (Full-Time)</MenuItem>
            </TextField>
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              <TextField
                select
                label="Currency"
                value={employeeTypeCurrency}
                onChange={(e) => setEmployeeTypeCurrency(e.target.value)}
                sx={{ minWidth: 110 }}
              >
                <MenuItem value="INR">INR</MenuItem>
                <MenuItem value="USD">USD</MenuItem>
                <MenuItem value="GBP">GBP</MenuItem>
              </TextField>
              <TextField
                label={employeeTypePayModel === 'Per Completed Interview' ? 'Pay Rate / Interview' : 'Fixed Pay Rate'}
                type="number"
                value={employeeTypeRate}
                onChange={(e) => setEmployeeTypeRate(e.target.value)}
                slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
                fullWidth
                required
              />
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>Active</Typography>
              <Switch
                checked={employeeTypeActive}
                onChange={(e) => setEmployeeTypeActive(e.target.checked)}
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setEmployeeTypeModal(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save</Button>
          </DialogActions>
        </form>
      </Dialog>
      {catalog === 'shifts' && <ShiftMasterTab shifts={shifts} setShifts={setShifts} />}
    </Paper>
  );
};
