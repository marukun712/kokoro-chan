export function createGauges(root: HTMLElement, names: string[], max: number) {
	const bars = new Map<string, HTMLProgressElement>();
	for (const name of names) {
		const label = document.createElement("label");
		label.textContent = name;
		const bar = document.createElement("progress");
		bar.max = max;
		label.append(bar);
		root.append(label);
		bars.set(name, bar);
	}
	return (values: Map<string, number>) => {
		for (const [name, bar] of bars) bar.value = values.get(name) ?? 0;
	};
}
