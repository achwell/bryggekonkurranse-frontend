import { functionalUpdate, type OnChangeFn, type PaginationState, type SortingState } from "@tanstack/react-table";
import { useSearchParams } from "react-router";

export const useListLocation = (defaultSort: string, sortableColumns: readonly string[]) => {
    const [params, setParams] = useSearchParams();
    const [column, direction] = (params.get("sortering") ?? "").split(".");
    const sorting: SortingState =
        column === "ingen"
        ? []
        : sortableColumns.includes(column) && (direction === "asc" || direction === "desc")
          ? [{ id: column, desc: direction === "desc" }]
          : [{ id: defaultSort, desc: false }];
    const page = Number(params.get("side"));
    const pagination = { pageIndex: Number.isSafeInteger(page) && page > 0 ? page - 1 : 0, pageSize: 10 };

    const update = (values: Record<string, string | undefined>, replace = false) => {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(values)) {
            if (value) {next.set(key, value);
} else {next.delete(key);
}
        }
        if (next.toString() !== params.toString()) {setParams(next, { replace, preventScrollReset: true });
}
    };

    const onSortingChange: OnChangeFn<SortingState> = (change) => {
        const [sort] = functionalUpdate(change, sorting);
        update({ sortering: sort ? `${sort.id}.${sort.desc ? "desc" : "asc"}` : "ingen", side: undefined });
    };
    const onPaginationChange: OnChangeFn<PaginationState> = (change) => {
        const { pageIndex } = functionalUpdate(change, pagination);
        update({ side: pageIndex > 0 ? String(pageIndex + 1) : undefined });
    };

    return { params, sorting, pagination, update, onSortingChange, onPaginationChange };
}
