import { Link } from "react-router-dom";
import type { Objective } from "../types/catalogue";
import Icon from "./Icon";

interface Props {
  objectives: Objective[];
  completed: Set<string>;
  listId: string;
  limit?: number;
}

export default function RouteTable({ objectives, completed, listId, limit }: Props) {
  const rows = limit ? objectives.slice(0, limit) : objectives;

  return (
    <div className="peak-table route-table" role="table" aria-label="Route list">
      <div className="peak-table__head" role="row">
        <span role="columnheader">#</span>
        <span role="columnheader">Route</span>
        <span role="columnheader">Grade</span>
        <span role="columnheader">Wall</span>
        <span role="columnheader">Record</span>
      </div>
      {rows.map((objective, index) => {
        const climbed = completed.has(objective.slug);
        const source = objective.sources[0];
        const wall = objective.facts?.wall;
        return (
          <div
            key={objective.slug}
            className={`peak-row route-row${climbed ? " peak-row--climbed" : ""}`}
            role="row"
          >
            <span className="peak-row__rank" role="cell">
              {index + 1}
            </span>
            <span className="peak-row__name" role="cell">
              <Link to={`/discover/route/${objective.slug}`}>
                {objective.name}
              </Link>
              <small>
                {objective.facts?.routeType ?? "Route"}
                {source ? (
                  <>
                    {" · "}
                    <a
                      href={source.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="route-row__source"
                    >
                      source ↗
                    </a>
                  </>
                ) : null}
              </small>
            </span>
            <span className="peak-row__range" role="cell">
              {objective.grade ?? "Unknown"}
            </span>
            <span className="peak-row__elevation" role="cell">
              {typeof wall === "string" || typeof wall === "number"
                ? wall
                : "Unknown wall"}
            </span>
            <span
              className={`peak-row__status${climbed ? " is-climbed" : ""}`}
              role="cell"
              aria-label={climbed ? "Climbed" : "Not climbed"}
            >
              {climbed ? (
                <>
                  <Icon name="check" size={14} />
                  <span>Climbed</span>
                </>
              ) : (
                <Link
                  to={`/log?list=${encodeURIComponent(listId)}&objective=${encodeURIComponent(objective.slug)}`}
                  className="text-link"
                >
                  Log
                </Link>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
