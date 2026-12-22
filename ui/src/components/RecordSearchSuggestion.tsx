const RecordSearchSuggestion = ({ name, id }: { name: string; id: string }) => (
  <div className="min-w-0">
    {name && <div className="truncate">{name}</div>}
    <div className="truncate font-mono text-xs text-foreground-muted">{id}</div>
  </div>
);

export default RecordSearchSuggestion;
