import React, { useEffect, useState } from 'react';
import {
  Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField,
} from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useAppState } from '../../../context/AppStateContext';
import { TablePaginationFooter } from '../../../components/TablePaginationFooter';
import { useTablePagination } from '../../../hooks/useTablePagination';

const identifiers = ['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])];

interface Props {
  zone: boolean;
  query: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  confirmDelete: (request: { label: string; description: string; remove: () => void }) => void;
}

export function DirectoryMaster({ zone, query, open, setOpen, confirmDelete }: Props) {
  const { teams, setTeams, zones, setZones } = useAppState();
  const [editing, setEditing] = useState('');
  const [name, setName] = useState('');
  const [iana, setIana] = useState('');
  const [error, setError] = useState('');
  const title = zone ? 'Time Zone' : 'Team';
  const rows = zone ? zones : teams.map(label => ({ label, iana: '' }));
  const visible = rows.filter(row => (row.label + ' ' + row.iana).toLowerCase().includes(query));
  const pagination = useTablePagination(visible);

  useEffect(() => {
    pagination.resetPage();
  }, [query, zone, pagination.resetPage]);

  function close() {
    setEditing('');
    setName('');
    setIana('');
    setError('');
    setOpen(false);
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    const label = name.trim();
    const id = iana.trim();
    if (!label) return setError('Enter a name.');
    if (zone) {
      try {
        if (id !== 'UTC' && !id.includes('/')) throw new Error();
        new Intl.DateTimeFormat('en', { timeZone: id });
      } catch {
        return setError('Enter a valid time zone such as Asia/Singapore.');
      }
    }
    const duplicate = rows.some(row => (row.iana || row.label) !== editing &&
      (row.label.toLowerCase() === label.toLowerCase() || (zone && row.iana.toLowerCase() === id.toLowerCase())));
    if (duplicate) return setError(title + ' already exists.');
    if (zone) {
      const entry = { label, iana: id };
      setZones(editing ? zones.map(z => z.iana === editing ? entry : z) : [...zones, entry]);
    } else {
      setTeams(editing ? teams.map(t => t === editing ? label : t) : [...teams, label]);
    }
    close();
  }

  return <>
    <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px' }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>{title} Name</TableCell>
          {zone && <TableCell>IANA Identifier</TableCell>}
          <TableCell align="right">Actions</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {pagination.pagedRows.map(row => <TableRow key={row.iana || row.label}>
            <TableCell>{row.label}</TableCell>
            {zone && <TableCell>{row.iana}</TableCell>}
            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
              <IconButton aria-label={'Edit ' + row.label} onClick={() => {
                setEditing(row.iana || row.label);
                setName(row.label);
                setIana(row.iana);
                setOpen(true);
              }}><EditOutlinedIcon fontSize="small" /></IconButton>
              <IconButton color="error" aria-label={'Delete ' + row.label} onClick={() => confirmDelete({
                label: row.label,
                description: 'Existing assignments will retain their saved values.',
                remove: () => {
                  if (zone) setZones(zones.filter(z => z.iana !== row.iana));
                  else setTeams(teams.filter(t => t !== row.label));
                },
              })}><DeleteOutlineOutlinedIcon fontSize="small" /></IconButton>
            </TableCell>
          </TableRow>)}
          {!visible.length && <TableRow><TableCell colSpan={zone ? 3 : 2}>No records found</TableCell></TableRow>}
        </TableBody>
      </Table>
    </TableContainer>
    <TablePaginationFooter
      count={visible.length}
      page={pagination.page}
      rowsPerPage={pagination.rowsPerPage}
      onPageChange={pagination.setPage}
      onRowsPerPageChange={pagination.handleRowsPerPageChange}
    />
    <Dialog open={open} onClose={close} fullWidth maxWidth="xs">
      <form onSubmit={save}>
        <DialogTitle>{editing ? 'Edit ' : 'Add '}{title}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2 }}>
          <TextField autoFocus required margin="dense" label={title + ' Name'} value={name}
            onChange={e => setName(e.target.value)}
            helperText={editing && !zone ? 'Existing assignments keep their original team name.' : undefined} />
          {zone && <Autocomplete freeSolo options={identifiers} inputValue={iana}
            disabled={!!editing} onInputChange={(_, value) => setIana(value)}
            renderInput={params => <TextField {...params} required label="IANA Identifier" placeholder="Asia/Singapore" />} />}
          {error && <div role="alert" style={{ color: 'var(--color-error-text)' }}>{error}</div>}
        </DialogContent>
        <DialogActions><Button onClick={close}>Cancel</Button><Button variant="contained" type="submit">Save</Button></DialogActions>
      </form>
    </Dialog>
  </>;
}
