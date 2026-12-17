import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AgGridModule } from 'ag-grid-angular';
import { PositionBlotterComponent } from './position-blotter.component';
import { PositionService } from 'main/app/service/position.service';
import { MockTradeService, MockTradeFeedService, positions } from 'main/app/test-utils/mocks.service';
import { TradeFeedService } from 'main/app/service/trade-feed.service';

describe('PositionBlotterComponent', () => {
  let component: PositionBlotterComponent;
  let fixture: ComponentFixture<PositionBlotterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PositionBlotterComponent],
      imports: [
        AgGridModule
      ],
      providers: [
        {
          provide: PositionService,
          useClass: MockTradeService
        },
        {
          provide: TradeFeedService,
          useClass: MockTradeFeedService
        }
      ]
    })
      .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(PositionBlotterComponent);
    component = fixture.componentInstance;
    component.positions = positions;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show given positions in the grid', async () => {
    const columns = fixture.nativeElement.querySelectorAll('.ag-header-cell');
    const rows = fixture.nativeElement.querySelectorAll('.ag-grid-scrolling-rows .ag-row');
    expect(columns.length).toEqual(2);
    expect(rows.length).toEqual(2);
    const firstRowCells = rows[0].querySelectorAll('.ag-cell');
    expect(firstRowCells[0].innerText).toEqual(component.positions[0].security);
    expect(firstRowCells[1].innerText).toEqual(component.positions[0].quantity.toString());
  });

  it('should update an existing position row instead of adding one', async () => {
    for (let attempt = 0; attempt < 200 && component.gridApi?.getDisplayedRowCount() !== 2; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    component.update({ ...positions[0], quantity: 999 });
    expect(component.gridApi.getDisplayedRowCount()).toEqual(2);
    expect(component.gridApi.getRowNode(`Position-${positions[0].security}`)!.data.quantity).toEqual(999);
  });

});
