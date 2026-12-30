css:
	npx tailwindcss -i css/input.css -o dist/tailwind.css --watch

css-prod:
	node scripts/build-pages.cjs
	npx tailwindcss -i css/input.css -o dist/tailwind.css --minify
	node scripts/build-pages.cjs

serve:
	python3 -m http.server 3000
