import { Link } from "react-router-dom";
import type { Objective } from "../types/catalogue";

interface Props {
  objectives: Objective[];
  limit?: number;
}

export default function RouteTable({ objectives, limit }: Props) {
  const rows = limit ? objectives.slice(0, limit) : objectives;

  return (
    <div className="peak-table route-table" role="table" aria-label="Route list">
      <div className="peak-table__head" role="row">
        <span role="columnheader">#</span>
        <span role="columnheader">Route</span>
        <span role="columnheader">Grade</span>
        <span role="columnheader">Wall</span>
      </div>
      {rows.map((objective, index) => {
        const source = objective.sources[0];
        const wall = objective.facts?.wall;
        return (
          <div key={objective.slug} className="peak-row route-row" role="row">
            <span className="peak-row__rank" role="cell">
              {index + 1}
            </span>
            <span className="peak-row__name" role="cell">
              <Link to={`/places/${objective.placeSlug}`}>{objective.name}</Link>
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
          </div>
        );
      })}
    </div>
  );
}
