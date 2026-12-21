import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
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
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { PageTransition } from '../../components/PageTransition';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adminApi, evaluatorsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, EvaluatorSkillsetDto, ExpertiseLevel, UserRole } from '../../types';
import { useTablePagination } from '../../hooks/useTablePagination';

const EXPERTISE_LEVELS: ExpertiseLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

interface SkillsetManagementPageProps {
  embedded?: boolean;
}

export const SkillsetManagementPage: React.FC<SkillsetManagementPageProps> = ({ embedded = false }) => {
  const { currentUser, evaluatorId } = useAuth();
  const { showToast } = useToast();
  const isAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN || currentUser?.role === UserRole.MAIN_ADMIN;

  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [selectedEvalId, setSelectedEvalId] = useState<string>(evaluatorId || '');
  const [skillsMaster, setSkillsMaster] = useState<Array<{ id: string; name: string; category: string }>>([]);
  const [loading, setLoading] = useState(true);

  // Add / Edit Skillset dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<EvaluatorSkillsetDto | null>(null);
  const [skillName, setSkillName] = useState('');
  const [category, setCategory] = useState('Backend');
  const [experienceYears, setExperienceYears] = useState<number>(3);
  const [expertiseLevel, setExpertiseLevel] = useState<ExpertiseLevel>('Advanced');
  const [isPrimary, setIsPrimary] = useState(true);

  // Admin: add new skill to global catalog
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [newCatalogSkill, setNewCatalogSkill] = useState('');
  const [newCatalogCat, setNewCatalogCat] = useState('Backend');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedEvaluators, masterRes] = await Promise.all([
        isAdmin
          ? evaluatorsApi.list().then((res) => res.evaluators)
          : evaluatorId
          ? evaluatorsApi.get(evaluatorId).then((res) => [res.evaluator])
          : Promise.resolve([] as EvaluatorProfileDto[]),
        adminApi.getSkillsMaster(),
      ]);
      setEvaluators(loadedEvaluators);
      setSkillsMaster(masterRes.skills);
      if (loadedEvaluators.length > 0) {
        setSelectedEvalId((prev) =>
          prev && loadedEvaluators.some((e) => e.id === prev) ? prev : evaluatorId || loadedEvaluators[0].id
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load skillsets', 'error');
    } finally {
      setLoading(false);
    }
  }, [evaluatorId, isAdmin, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeEvaluator = evaluators.find((e) => e.id === selectedEvalId) || evaluators[0];

  const replaceEvaluator = (updated: EvaluatorProfileDto) => {
    setEvaluators((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
  };

  const openAddSkill = () => {
    setEditingSkill(null);
    setSkillName(skillsMaster[0]?.name || 'Python');
    setCategory(skillsMaster[0]?.category || 'Backend');
    setExperienceYears(3);
    setExpertiseLevel('Advanced');
    setIsPrimary(true);
    setDialogOpen(true);
  };

  const openEditSkill = (sk: EvaluatorSkillsetDto) => {
    setEditingSkill(sk);
    setSkillName(sk.skillName);
    setCategory(sk.category);
    setExperienceYears(sk.experienceYears);
    setExpertiseLevel(sk.expertiseLevel);
    setIsPrimary(sk.isPrimary);
    setDialogOpen(true);
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvaluator || !skillName.trim()) return;
    try {
      if (editingSkill) {
        const res = await evaluatorsApi.updateSkillset(activeEvaluator.id, editingSkill.id, {
          skillName: skillName.trim(),
          category,
          experienceYears: Number(experienceYears),
          expertiseLevel,
          isPrimary,
        });
        replaceEvaluator(res.evaluator);
        showToast(`Updated ${skillName.trim()} (${experienceYears} yrs)`, 'success');
      } else {
        const res = await evaluatorsApi.addSkillset(activeEvaluator.id, {
          skillName: skillName.trim(),
          category,
          experienceYears: Number(experienceYears),
          expertiseLevel,
          isPrimary,
        });
        replaceEvaluator(res.evaluator);
        showToast(`Added ${skillName.trim()} (${experienceYears} yrs)`, 'success');
      }
      setDialogOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save skillset', 'error');
    }
  };

  const handleDeleteSkill = async (sk: EvaluatorSkillsetDto) => {
    if (!activeEvaluator) return;
    try {
      const res = await evaluatorsApi.deleteSkillset(activeEvaluator.id, sk.id);
      replaceEvaluator(res.evaluator);
      showToast(`Removed ${sk.skillName} and rebalanced preferences`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove skillset', 'error');
    }
  };

  const handleMovePreference = async (index: number, direction: -1 | 1) => {
    if (!activeEvaluator) return;
    const sorted = [...activeEvaluator.skillsets].sort((a, b) => a.preferenceRank - b.preferenceRank);
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const swapped = [...sorted];
    const [moved] = swapped.splice(index, 1);
    swapped.splice(targetIdx, 0, moved);

    try {
      const res = await evaluatorsApi.reorderPreferences(
        activeEvaluator.id,
        swapped.map((s) => s.id)
      );
      replaceEvaluator(res.evaluator);
      showToast(`Updated preference ranking (#1: ${swapped[0].skillName})`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reorder preferences', 'error');
    }
  };

  const handleAddMasterSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatalogSkill.trim()) return;
    try {
      await adminApi.addSkillMaster(newCatalogSkill.trim(), newCatalogCat);
      showToast(`Added "${newCatalogSkill.trim()}" to Skill Master catalog`, 'success');
      setNewCatalogSkill('');
      setCatalogOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add skill to catalog', 'error');
    }
  };

  const sortedSkillsets = activeEvaluator
    ? [...activeEvaluator.skillsets].sort((a, b) => a.preferenceRank - b.preferenceRank)
    : [];

  const skillsetPagination = useTablePagination(sortedSkillsets);

  const body = (
    <>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: embedded ? 2 : 3 }}>
        <Box>
          <Typography
            variant={embedded ? 'subtitle1' : 'h4'}
            sx={{ fontWeight: 700, fontSize: embedded ? undefined : { xs: '1.4rem', md: '1.7rem' } }}
          >
            {isAdmin ? 'Evaluator Skillset & Preference Management' : 'Technical Skillsets & Preferences'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Manage individual technology experience durations, expertise levels, and preference priority rankings (Rank 1 = highest priority)
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25 }}>
          {isAdmin && (
            <Button variant="outlined" onClick={() => setCatalogOpen(true)}>
              Add Catalog Skill
            </Button>
          )}
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAddSkill} disabled={!activeEvaluator}>
            Add Skillset
          </Button>
        </Box>
      </Box>

      {isAdmin && evaluators.length > 0 && (
        <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Select Evaluator"
            value={selectedEvalId}
            onChange={(e) => {
              setSelectedEvalId(e.target.value);
              skillsetPagination.resetPage();
            }}
            sx={{ minWidth: 280 }}
          >
            {evaluators.map((ev) => (
              <MenuItem key={ev.id} value={ev.id}>
                {ev.name} ({ev.employeeId}) — {ev.skillsets.length} skills
              </MenuItem>
            ))}
          </TextField>
          {activeEvaluator && (
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
              Overall Experience: <strong>{activeEvaluator.overallExperienceYears} Years</strong> · Primary Expertise:{' '}
              <strong>{activeEvaluator.expertiseLevel}</strong> · Status: <strong>{activeEvaluator.availabilityStatus}</strong>
            </Typography>
          )}
        </Paper>
      )}

      <Paper sx={{ border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <TableContainer>
          <Table size="small" sx={embedded ? { tableLayout: { xs: 'auto', md: 'fixed' } } : undefined}>
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700, ...(embedded ? { width: '10%' } : {}) }}>Preference</TableCell>
                <TableCell sx={{ fontWeight: 700, ...(embedded ? { width: '16%' } : {}) }}>Skillset</TableCell>
                <TableCell sx={{ fontWeight: 700, ...(embedded ? { width: '17%' } : {}) }}>Category</TableCell>
                <TableCell
                  sx={{ fontWeight: 700, ...(embedded ? { width: '13%' } : {}) }}
                  align={embedded ? 'left' : 'right'}
                >
                  Experience
                </TableCell>
                <TableCell sx={{ fontWeight: 700, ...(embedded ? { width: '15%' } : {}) }}>Expertise Level</TableCell>
                <TableCell sx={{ fontWeight: 700, ...(embedded ? { width: '13%' } : {}) }}>Classification</TableCell>
                <TableCell sx={{ fontWeight: 700, ...(embedded ? { width: '16%' } : {}) }} align="right">
                  Priority &amp; Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                    Loading skillsets...
                  </TableCell>
                </TableRow>
              ) : sortedSkillsets.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 4, color: 'var(--color-text-secondary)' }}>
                    No technical skillsets configured yet. Click "Add Skillset" to get started.
                  </TableCell>
                </TableRow>
              ) : (
                skillsetPagination.pagedRows.map((sk, idx) => (
                  <TableRow key={sk.id} hover>
                    <TableCell>
                      <Chip
                        size="small"
                        label={`#${sk.preferenceRank}`}
                        color={sk.preferenceRank === 1 ? 'primary' : 'default'}
                        sx={{ fontWeight: 700 }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{sk.skillName}</TableCell>
                    <TableCell>{sk.category}</TableCell>
                    <TableCell align={embedded ? 'left' : 'right'} className="tabular-nums" sx={{ fontWeight: 600 }}>
                      {sk.experienceYears} {sk.experienceYears === 1 ? 'Year' : 'Years'}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={sk.expertiseLevel}
                        color={sk.expertiseLevel === 'Expert' ? 'success' : sk.expertiseLevel === 'Advanced' ? 'primary' : 'default'}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" sx={{ fontWeight: 600, color: sk.isPrimary ? 'var(--color-primary)' : 'var(--color-text-secondary)' }}>
                        {sk.isPrimary ? 'Primary' : 'Secondary'}
                      </Typography>
                    </TableCell>
                    <TableCell align="right" sx={embedded ? { whiteSpace: 'nowrap' } : undefined}>
                      <Tooltip title="Move priority up">
                        <span>
                          <IconButton
                            size="small"
                            disabled={skillsetPagination.page * skillsetPagination.rowsPerPage + idx === 0}
                            onClick={() =>
                              handleMovePreference(skillsetPagination.page * skillsetPagination.rowsPerPage + idx, -1)
                            }
                          >
                            <ArrowUpwardIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Move priority down">
                        <span>
                          <IconButton
                            size="small"
                            disabled={skillsetPagination.page * skillsetPagination.rowsPerPage + idx === sortedSkillsets.length - 1}
                            onClick={() =>
                              handleMovePreference(skillsetPagination.page * skillsetPagination.rowsPerPage + idx, 1)
                            }
                          >
                            <ArrowDownwardIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Edit skillset experience / level">
                        <IconButton size="small" onClick={() => openEditSkill(sk)}>
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Remove skillset">
                        <IconButton size="small" color="error" onClick={() => handleDeleteSkill(sk)}>
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={sortedSkillsets.length}
          page={skillsetPagination.page}
          rowsPerPage={skillsetPagination.rowsPerPage}
          onPageChange={skillsetPagination.setPage}
          onRowsPerPageChange={skillsetPagination.handleRowsPerPageChange}
        />
      </Paper>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveSkill}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editingSkill ? 'Update Skillset' : 'Add Technical Skillset'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              select
              label="Technical Skill"
              value={skillsMaster.some((m) => m.name === skillName) ? skillName : '__custom__'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__custom__') {
                  setSkillName('');
                } else {
                  setSkillName(val);
                  const found = skillsMaster.find((m) => m.name === val);
                  if (found) setCategory(found.category);
                }
              }}
              disabled={Boolean(editingSkill)}
            >
              {skillsMaster.map((m) => (
                <MenuItem key={m.id} value={m.name}>
                  {m.name} ({m.category})
                </MenuItem>
              ))}
              <MenuItem value="__custom__">Custom Skill...</MenuItem>
            </TextField>

            {(!skillsMaster.some((m) => m.name === skillName) || editingSkill) && (
              <TextField
                label="Skill Name"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                required
              />
            )}

            <TextField select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {['Backend', 'Frontend', 'Cloud & DevOps', 'Data & AI', 'Security & QA', 'Architecture'].map((cat) => (
                <MenuItem key={cat} value={cat}>
                  {cat}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Experience in this Skill (Years)"
              type="number"
              slotProps={{ htmlInput: { min: 0, max: 40, step: 0.5 } }}
              value={experienceYears}
              onChange={(e) => setExperienceYears(Number(e.target.value))}
              required
            />

            <TextField
              select
              label="Expertise Level"
              value={expertiseLevel}
              onChange={(e) => setExpertiseLevel(e.target.value as ExpertiseLevel)}
            >
              {EXPERTISE_LEVELS.map((lvl) => (
                <MenuItem key={lvl} value={lvl}>
                  {lvl}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              select
              label="Skill Classification"
              value={isPrimary ? 'primary' : 'secondary'}
              onChange={(e) => setIsPrimary(e.target.value === 'primary')}
            >
              <MenuItem value="primary">Primary Skillset</MenuItem>
              <MenuItem value="secondary">Secondary Skillset</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              {editingSkill ? 'Save Changes' : 'Add Skillset'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={catalogOpen} onClose={() => setCatalogOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleAddMasterSkill}>
          <DialogTitle sx={{ fontWeight: 700 }}>Add Skill to Master Catalog</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField label="Skill Name" value={newCatalogSkill} onChange={(e) => setNewCatalogSkill(e.target.value)} required />
            <TextField select label="Category" value={newCatalogCat} onChange={(e) => setNewCatalogCat(e.target.value)}>
              {['Backend', 'Frontend', 'Cloud & DevOps', 'Data & AI', 'Security & QA', 'Architecture'].map((cat) => (
                <MenuItem key={cat} value={cat}>
                  {cat}
                </MenuItem>
              ))}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setCatalogOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Add Skill</Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );

  return embedded ? body : <PageTransition>{body}</PageTransition>;
};
