import React, { useMemo, useState } from 'react';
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
import { ALL_TIMEZONES } from '../../../utils/formatters';
import { ShiftMasterTab } from './ShiftMasterTab';
import { useShiftMasterStore } from '../../../services/shiftMasterStorage';
import {
  ClientOrg,
  Department,
  EvaluationRoundMaster,
  MarketBillingConfig,
  MarketType,
  SkillCategory,
  SkillMasterItem,
} from '../../../types';

type MasterCatalog = 'departments' | 'clients' | 'skills' | 'rounds' | 'markets' | 'shifts';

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
    departments,
    clients,
    skillsMaster,
    roundsMaster,
    marketConfigs,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    addClient,
    updateClient,
    deleteClient,
    addSkillMaster,
    updateSkillMaster,
    deleteSkillMaster,
    addRoundMaster,
    updateRoundMaster,
    deleteRoundMaster,
    updateMarketConfig,
  } = useAppState();
  const { showToast } = useToast();

  const [catalog, setCatalog] = useState<MasterCatalog>('departments');
  const [search, setSearch] = useState('');
  const [shifts, setShifts] = useShiftMasterStore();

  // Department Modal state
  const [deptModal, setDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptHead, setDeptHead] = useState('');
  const [deptTeams, setDeptTeams] = useState('');

  // Client Modal state
  const [clientModal, setClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientOrg | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientMarket, setClientMarket] = useState<MarketType>('Domestic');
  const [clientIndustry, setClientIndustry] = useState('');
  const [clientMgr, setClientMgr] = useState('');
  const [clientRoles, setClientRoles] = useState(3);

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
  const [marketModal, setMarketModal] = useState<MarketBillingConfig | null>(null);
  const [mktStdRate, setMktStdRate] = useState(0);
  const [mktSnrRate, setMktSnrRate] = useState(0);
  const [mktSla, setMktSla] = useState(24);
  const [mktCycleDay, setMktCycleDay] = useState(28);
  const [mktTz, setMktTz] = useState('Asia/Kolkata');

  const q = search.trim().toLowerCase();

  const filteredDepts = useMemo(
    () =>
      departments.filter(
        (d) =>
          !q ||
          d.name.toLowerCase().includes(q) ||
          d.code.toLowerCase().includes(q) ||
          d.headName.toLowerCase().includes(q)
      ),
    [departments, q]
  );

  const filteredClients = useMemo(
    () =>
      clients.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.industry.toLowerCase().includes(q) ||
          c.market.toLowerCase().includes(q) ||
          c.accountManager.toLowerCase().includes(q)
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

  const openAddCurrent = () => {
    if (catalog === 'departments') {
      setEditingDept(null);
      setDeptName('');
      setDeptCode('');
      setDeptHead('');
      setDeptTeams('');
      setDeptModal(true);
    } else if (catalog === 'clients') {
      setEditingClient(null);
      setClientName('');
      setClientMarket('Domestic');
      setClientIndustry('');
      setClientMgr('');
      setClientRoles(2);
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
    }
  };

  const handleSaveDept = (e: React.FormEvent) => {
    e.preventDefault();
    const teams = deptTeams.split(',').map((t) => t.trim()).filter(Boolean);
    if (editingDept) {
      updateDepartment(editingDept.id, {
        name: deptName.trim(),
        code: deptCode.trim().toUpperCase(),
        headName: deptHead.trim(),
        teams,
      });
      showToast(`Updated department "${deptName.trim()}"`, 'success');
    } else {
      addDepartment({
        name: deptName.trim(),
        code: deptCode.trim().toUpperCase(),
        headName: deptHead.trim(),
        teams,
        activeEvaluations: 0,
      });
      showToast(`Added department "${deptName.trim()}"`, 'success');
    }
    setDeptModal(false);
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingClient) {
      updateClient(editingClient.id, {
        name: clientName.trim(),
        market: clientMarket,
        industry: clientIndustry.trim(),
        accountManager: clientMgr.trim(),
        activeRoles: clientRoles,
      });
      showToast(`Updated client "${clientName.trim()}"`, 'success');
    } else {
      addClient({
        name: clientName.trim(),
        market: clientMarket,
        industry: clientIndustry.trim(),
        accountManager: clientMgr.trim(),
        activeRoles: clientRoles,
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

  const handleSaveMarket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!marketModal) return;
    updateMarketConfig(marketModal.id, {
      standardRate: mktStdRate,
      seniorRate: mktSnrRate,
      slaHours: mktSla,
      billingCycleDay: mktCycleDay,
      defaultTimezone: mktTz,
    });
    showToast(`Updated ${marketModal.market} market rates & SLA`, 'success');
    setMarketModal(null);
  };

  const catalogOptions: { id: MasterCatalog; label: string; count: number }[] = [
    { id: 'departments', label: 'Departments & Teams', count: departments.length },
    { id: 'clients', label: 'Clients & Markets', count: clients.length },
    { id: 'skills', label: 'Skills & Tech Stacks', count: skillsMaster.length },
    { id: 'rounds', label: 'Rounds & Rubrics', count: roundsMaster.length },
    { id: 'markets', label: 'Market Rates & SLA', count: marketConfigs.length },
    { id: 'shifts', label: 'Shift Master', count: shifts.length },
  ];

  return (
    <Paper
      sx={{
        p: { xs: 2.25, sm: 3 },
        border: '1px solid var(--color-border)',
        borderRadius: '10px',
        background: 'var(--color-bg-card-gloss)',
      }}
    >
      {/* Header */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.35 }}>
            System Masters & Reference Catalogs
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
            Centralized master tables governing departments, client markets, skill taxonomies, evaluation rubrics, and currency-isolated rates.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
          {catalog !== 'markets' && catalog !== 'shifts' && (
            <>
              <TextField
                size="small"
                placeholder="Filter master records..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ minWidth: 200 }}
              />
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={openAddCurrent}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                {catalog === 'departments'
                  ? 'Add Department'
                  : catalog === 'clients'
                  ? 'Add Client'
                  : catalog === 'skills'
                  ? 'Add Skill'
                  : 'Add Round'}
              </Button>
            </>
          )}
        </Box>
      </Box>

      {/* Catalog Selector Strip */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 0.75,
          p: 0.5,
          mb: 2.5,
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
              size="small"
              onClick={() => {
                setCatalog(opt.id);
                setSearch('');
              }}
              sx={{
                px: 1.5,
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

      {/* 1. Departments & Teams */}
      {catalog === 'departments' && (
        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Code</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Department Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Practice Head</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Sub-Teams</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Active Evals</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredDepts.map((d) => (
                <TableRow key={d.id} hover>
                  <TableCell className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {d.code}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{d.name}</TableCell>
                  <TableCell>{d.headName}</TableCell>
                  <TableCell>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                      {d.teams.join(' · ')}
                    </Typography>
                  </TableCell>
                  <TableCell align="center" className="tabular-nums" sx={{ fontWeight: 700 }}>
                    {d.activeEvaluations}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit Department">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingDept(d);
                          setDeptName(d.name);
                          setDeptCode(d.code);
                          setDeptHead(d.headName);
                          setDeptTeams(d.teams.join(', '));
                          setDeptModal(true);
                        }}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete Department">
                      <IconButton
                        size="small"
                        sx={{ color: 'var(--color-error)' }}
                        onClick={() => {
                          deleteDepartment(d.id);
                          showToast(`Removed department "${d.name}"`, 'info');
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
      )}

      {/* 2. Clients & Markets */}
      {catalog === 'clients' && (
        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Client ID</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client Organization</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Market</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Industry</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Account Manager</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Active Roles</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredClients.map((c) => (
                <TableRow key={c.id} hover>
                  <TableCell className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {c.id}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{c.name}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{c.market}</TableCell>
                  <TableCell>{c.industry}</TableCell>
                  <TableCell>{c.accountManager}</TableCell>
                  <TableCell align="center" className="tabular-nums" sx={{ fontWeight: 700 }}>
                    {c.activeRoles}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit Client">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingClient(c);
                          setClientName(c.name);
                          setClientMarket(c.market);
                          setClientIndustry(c.industry);
                          setClientMgr(c.accountManager);
                          setClientRoles(c.activeRoles);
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
                          deleteClient(c.id);
                          showToast(`Removed client "${c.name}"`, 'info');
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
      )}

      {/* 3. Skills & Tech Stacks Master */}
      {catalog === 'skills' && (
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
              {filteredSkills.map((s) => (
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
                          deleteSkillMaster(s.id);
                          showToast(`Removed skill "${s.name}"`, 'info');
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
      )}

      {/* 4. Evaluation Rounds & Rubrics Master */}
      {catalog === 'rounds' && (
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
              {filteredRounds.map((r) => (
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
                          deleteRoundMaster(r.id);
                          showToast(`Removed round "${r.name}"`, 'info');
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
      )}

      {/* 5. Market Rates, Currencies & SLA Master */}
      {catalog === 'markets' && (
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
              {marketConfigs.map((m) => (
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
                    <Button size="small" variant="outlined" onClick={() => openMarketEdit(m)}>
                      Configure
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Department Dialog */}
      <Dialog open={deptModal} onClose={() => setDeptModal(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveDept}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editingDept ? 'Edit Department' : 'Add Department'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField label="Department Name" value={deptName} onChange={(e) => setDeptName(e.target.value)} required />
            <TextField label="Code (e.g. BE)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} required />
            <TextField label="Practice Head" value={deptHead} onChange={(e) => setDeptHead(e.target.value)} required />
            <TextField label="Sub-Teams (comma-separated)" value={deptTeams} onChange={(e) => setDeptTeams(e.target.value)} required />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setDeptModal(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save</Button>
          </DialogActions>
        </form>
      </Dialog>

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
            <TextField label="Account Manager" value={clientMgr} onChange={(e) => setClientMgr(e.target.value)} required />
            <TextField
              label="Active Roles"
              type="number"
              value={clientRoles}
              onChange={(e) => setClientRoles(Number(e.target.value))}
            />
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
      <Dialog open={Boolean(marketModal)} onClose={() => setMarketModal(null)} maxWidth="xs" fullWidth>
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
                {ALL_TIMEZONES.map((tz) => (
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
              <Button onClick={() => setMarketModal(null)}>Cancel</Button>
              <Button type="submit" variant="contained" startIcon={<SaveOutlinedIcon fontSize="small" />}>
                Update Market
              </Button>
            </DialogActions>
          </form>
        )}
      </Dialog>
      {catalog === 'shifts' && <ShiftMasterTab shifts={shifts} setShifts={setShifts} />}
    </Paper>
  );
};
