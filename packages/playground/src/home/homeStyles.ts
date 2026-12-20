/**
 * The playground home page's styles, rendered as one `<style>` element by
 * `PlaygroundPage`. A string rather than a `.css` file keeps the playground
 * build free of CSS assets (the build check that Studio's CSS stays in its
 * shadow root looks for none).
 */
export const homeCss = `
.pg-home {
  position: fixed;
  inset: 0;
  background: #1b1c1e;
  overflow: auto;
  font-family: ui-sans-serif, sans-serif;
}
.pg-content {
  padding: 0 5rem;
}
@media screen and (max-width: 920px) {
  .pg-content {
    padding: 0 2rem;
  }
}
.pg-title {
  padding: 1rem 0;
}

.pg-header {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 1rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.pg-header-group {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
}
.pg-logo {
  font-family: 'Inter', sans-serif;
  font-weight: 400;
  font-size: 16px;
  line-height: 1;
  margin: 0;
}
.pg-version {
  padding: 6px 16px;
  background: rgba(34, 103, 99, 0.38);
  border-radius: 30px;
  font-family: 'Source Code Pro', 'Monaco', monospace;
  font-weight: 400;
  font-size: 13px;
  line-height: 17px;
  color: #64c4bf;
}
.pg-link {
  font-family: 'Inter', sans-serif;
  font-weight: 400;
  font-size: 16px;
  line-height: 1;
  text-decoration: none;
  display: inline-flex;
  padding: 0.5rem;
  color: #ffffff;
  transition: color 0.2s ease-in;
}
.pg-link:hover,
.pg-link:focus {
  color: #64c4bf;
}

.pg-section-header {
  font-family: 'Inter', sans-serif;
  font-weight: 400;
  font-size: 16px;
  line-height: 19px;
  text-transform: capitalize;
  color: rgba(255, 255, 255, 0.5);
  user-select: none;
}
.pg-section-header[data-collapsible] {
  text-decoration: underline;
  cursor: pointer;
}
.pg-items {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 1rem;
  margin-bottom: 2rem;
}
.pg-item {
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 4px;
  text-decoration: none;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.pg-item:hover {
  border-color: rgba(255, 255, 255, 0.16);
  background-color: rgba(255, 255, 255, 0.04);
}
.pg-item-desc {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 8px 12px;
  gap: 4px;
}
.pg-item-desc > h3 {
  margin: 0;
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  font-size: 15px;
  line-height: 18px;
  color: rgba(255, 255, 255, 0.8);
}
`
